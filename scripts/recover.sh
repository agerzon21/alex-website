#!/bin/bash
# recover.sh: brings gerz.dev back on other services when Cloady is down (CLOADY-MIGRATION.md section 8). The runbook is docs/redesign/RECOVERY.md.
#
#   bash scripts/recover.sh            the real recovery: a new Neon database from the newest backup, the site on Vercel, DNS at Cloudflare, then the checks
#   bash scripts/recover.sh --drill    the same on test names (gerz-drill-...), against a copy, with nothing sent to clients. It NEVER changes DNS.
#   options: --env-file <file>   the site's settings as NAME=value lines (otherwise they are pasted at a hidden prompt)
#            --project <name>    the Vercel project (default: gerz-recovered, or gerz-drill in a drill)
#            --from <step>       start at a later step after a stop (1 to 7); what earlier steps made is read from .recovery/state
#
# Every key is typed at a hidden prompt or read from your own file, held only in this shell, and never put on a command line, in a log or in git.
# Bash 3.2 (macOS) or newer. Needs: node 22.18+, npm, curl, git, pg_restore and psql 17+ (brew install postgresql@18), and the Vercel CLI (npm i -g vercel).
set -u -o pipefail
export LC_ALL=C
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; cd "$REPO" || exit 1
DRILL=0; ENV_FILE=''; PROJECT=''; FROM=1
while [ $# -gt 0 ]; do
  case "$1" in
    --drill) DRILL=1;; --env-file) ENV_FILE="${2:-}"; shift;; --project) PROJECT="${2:-}"; shift;; --from) FROM="${2:-1}"; shift;;
    -h|--help) sed -n '2,13p' "$0"; exit 0;;
    *) echo "unknown option: $1 (see --help)"; exit 2;;
  esac; shift
done
LIVE_DOMAIN=gerz.dev; SITE="https://www.$LIVE_DOMAIN"
# NEON_API, CF_API and TEST_TARGET only exist to test this script against stand-ins (docs/redesign/tests/cloady/recover.sh).
NEON_API="${NEON_API:-https://console.neon.tech/api/v2}"; CF_API="${CF_API:-https://api.cloudflare.com/client/v4}"
VERCEL_A="${VERCEL_A:-76.76.21.21}"; VERCEL_CNAME="${VERCEL_CNAME:-cname.vercel-dns.com}"; NEON_REGION="${NEON_REGION:-aws-us-east-1}"
STAMP="$(date -u +%Y%m%d-%H%M)"
if [ "$DRILL" = 1 ]; then PROJECT="${PROJECT:-gerz-drill}"; DBNAME="gerz-drill-$STAMP"; else PROJECT="${PROJECT:-gerz-recovered}"; DBNAME="gerz-recovered-$STAMP"; fi
[ "$DRILL" = 1 ] && case "$PROJECT" in *drill*) ;; *) echo "A drill's Vercel project must have 'drill' in its name, so it can never be the live one."; exit 2;; esac
mkdir -p .recovery && chmod 700 .recovery
WORK="$REPO/.recovery/$STAMP$([ "$DRILL" = 1 ] && echo -drill)"; mkdir -p "$WORK" && chmod 700 "$WORK"; LOG="$WORK/log.txt"; STATE="$REPO/.recovery/state$([ "$DRILL" = 1 ] && echo -drill)"
[ "$FROM" -le 1 ] && rm -f "$STATE"
T0=$(date +%s); TS=$T0
log() { printf '%s  %s\n' "$(date +%H:%M:%S)" "$*" | tee -a "$LOG"; }
mins() { local s=$(( $(date +%s) - $1 )); printf '%dm%02ds' $((s / 60)) $((s % 60)); }
step() { TS=$(date +%s); log ""; log "== Step $1: $2 (total so far $(mins "$T0"))"; }
done_step() { log "   done in $(mins "$TS")"; }
die() { log "STOPPED: $*"; log "Nothing after this step ran. Fix it, then: bash scripts/recover.sh $([ "$DRILL" = 1 ] && echo '--drill ')--from <step>"; exit 1; }
cleanup() { rm -f "$WORK/db.dump" "$WORK/jar" "$WORK/event.json" "$WORK/restore.txt" 2>/dev/null; } # restore.txt: pg_restore's errors can quote rows
trap cleanup EXIT
save() { grep -v "^$1=" "$STATE" 2>/dev/null > "$STATE.new"; printf '%s=%s\n' "$1" "$2" >> "$STATE.new"; mv "$STATE.new" "$STATE"; chmod 600 "$STATE"; }
load() { sed -n "s/^$1=//p" "$STATE" 2>/dev/null | tail -1; }
# JSON from stdin: the expression gets the parsed object as o.
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{let o;try{o=JSON.parse(s)}catch{o=null}const v=(new Function("o","try{return ("+process.argv[1]+")}catch{return null}"))(o);process.stdout.write(v==null?"":typeof v==="string"?v:JSON.stringify(v))})' "$1"; }
# An API call with a key that never stands on a command line: curl reads its header from stdin. Prints the body, then the status on the last line.
api() { local tok="${!1}" m="$2" u="$3" b="${4:-}"
  if [ -n "$b" ]; then printf 'header = "Authorization: Bearer %s"\nheader = "Content-Type: application/json"\n' "$tok" | curl -sS --max-time 60 -K - -X "$m" --data-binary "$b" -w '\n%{http_code}' "$u"
  else printf 'header = "Authorization: Bearer %s"\n' "$tok" | curl -sS --max-time 60 -K - -X "$m" -w '\n%{http_code}' "$u"; fi; }
body() { sed '$d'; }; code() { tail -1; }
# Questions come from the terminal; without one (a test, a pipe) from standard input.
TTY=/dev/tty; SAY=/dev/tty; { : < /dev/tty; } 2>/dev/null || { TTY=/dev/stdin; SAY=/dev/stderr; }
ask_secret() { local var="$1" prompt="$2" v=''; [ -n "${!var:-}" ] && return 0; printf '%s: ' "$prompt" > "$SAY"; IFS= read -rs v < "$TTY"; printf '\n' > "$SAY"; [ -n "$v" ] || die "$var is needed"; printf -v "$var" '%s' "$v"; }
ask_plain() { local var="$1" prompt="$2" def="${3:-}" v=''; [ -n "${!var:-}" ] && return 0; printf '%s%s: ' "$prompt" "${def:+ [$def]}" > "$SAY"; IFS= read -r v < "$TTY"; v="${v:-$def}"; [ -n "$v" ] || die "$var is needed"; printf -v "$var" '%s' "$v"; }
rand() { node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))'; }
check() { local name="$1" ok="$2" info="${3:-}"; if [ "$ok" = 1 ]; then log "   OK    $name $info"; else log "   FAIL  $name $info"; FAILS=$((FAILS + 1)); fi; }
FAILS=0

log "gerz.dev recovery, $([ "$DRILL" = 1 ] && echo 'DRILL (test names, DNS untouched)' || echo 'LIVE'), started $(date -u '+%Y-%m-%d %H:%M UTC'). Log: $LOG"

# ---------------------------------------------------------------- 0
step 0 "the tools on this computer"
missing=''
for t in node npm curl git pg_restore psql; do command -v "$t" >/dev/null || missing="$missing $t"; done
command -v vercel >/dev/null || missing="$missing vercel(npm i -g vercel)"
[ -z "$missing" ] || die "missing:$missing. brew install node postgresql@18 && npm i -g vercel"
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' || die "node $(node -v) is too old: 22.18 or newer reads the TypeScript of scripts/offsite-get.ts"
PGV=$(pg_restore --version | sed -E 's/.* ([0-9]+)(\.[0-9]+)*.*/\1/'); [ "${PGV:-0}" -ge 17 ] || die "pg_restore $PGV is too old: the backups come from pg_dump 18 (brew install postgresql@18, then put its bin first in PATH)"
[ -f scripts/env-checklist.txt ] || die "scripts/env-checklist.txt is missing"
git fetch -q origin main || die "git can't reach GitHub"
COMMIT=$(git rev-parse --short origin/main); log "   site code: origin/main $COMMIT; pg_restore $PGV; $(vercel --version 2>/dev/null | tail -1)"
if [ "$DRILL" = 0 ] && [ "$FROM" -le 1 ]; then
  if curl -fsS --max-time 10 -o /dev/null "$SITE/robots.txt"; then log "   NOTE: $SITE answers right now."; ask_plain CONFIRM_UP "The live site still answers. Type 'flip anyway' to go on"; [ "$CONFIRM_UP" = 'flip anyway' ] || die "stopped: the live site answers"; fi
  ask_plain CONFIRM "This moves www.gerz.dev to Vercel and a new database. Type 'recover' to go on"; [ "$CONFIRM" = recover ] || die "not confirmed"
fi
done_step

# ---------------------------------------------------------------- 1
if [ "$FROM" -le 2 ]; then
step 1 "keys, typed at hidden prompts"
log "   The backup storage key may be a read-only one (Bitwarden: 'gerz.dev recovery')."
ask_plain OFFSITE_ENDPOINT "Backup storage address (https://...)"; ask_plain OFFSITE_BUCKET "Backup bucket"; ask_plain OFFSITE_REGION "Storage region" auto
ask_secret OFFSITE_KEY_ID "Storage key id (hidden)"; ask_secret OFFSITE_SECRET "Storage secret (hidden)"; ask_secret OFFSITE_PASSPHRASE "Backup passphrase (hidden)"
export OFFSITE_ENDPOINT OFFSITE_BUCKET OFFSITE_REGION OFFSITE_KEY_ID OFFSITE_SECRET OFFSITE_PASSPHRASE
fi
[ "$FROM" -le 3 ] && ask_secret NEON_API_KEY "Neon API key (hidden)"
[ "$FROM" -le 6 ] && [ "$DRILL" = 0 ] && ask_secret CF_TOKEN "Cloudflare token for the gerz.dev zone, DNS edit (hidden)"
[ "$FROM" -le 6 ] && [ "$DRILL" = 1 ] && ask_secret CF_TOKEN "Cloudflare token (hidden; a drill only reads the zone)"
[ "$FROM" -le 2 ] && done_step

# ---------------------------------------------------------------- 2
if [ "$FROM" -le 2 ]; then
step 2 "the newest backup, from outside Cloady"
node scripts/offsite-get.ts newest 2>&1 | tee -a "$LOG" || die "no backup could be listed"
node scripts/offsite-get.ts fetch "$WORK/db.dump" 2>&1 | tee -a "$LOG"; [ -s "$WORK/db.dump" ] || die "the backup could not be downloaded or unlocked"
TABLES=$(pg_restore -l "$WORK/db.dump" | grep -c ' TABLE public ' || true); log "   $(du -h "$WORK/db.dump" | cut -f1) unlocked, $TABLES tables in it"; save TABLES "$TABLES"
done_step
fi

# ---------------------------------------------------------------- 3
neon_uri() { api NEON_API_KEY GET "$NEON_API/projects/$1/connection_uri?database_name=$2&role_name=$3&pooled=$4" | body | json 'o.uri'; }
if [ "$FROM" -le 3 ]; then
step 3 "a new database at Neon ($DBNAME), and the backup in it"
R=$(api NEON_API_KEY POST $NEON_API/projects "{\"project\":{\"name\":\"$DBNAME\",\"region_id\":\"$NEON_REGION\",\"pg_version\":18}}")
if [ "$(echo "$R" | code)" != 201 ] && [ "$(echo "$R" | code)" != 200 ]; then
  log "   Postgres 18 refused ($(echo "$R" | code): $(echo "$R" | body | json 'o.message' | cut -c1-120)); trying 17"
  R=$(api NEON_API_KEY POST $NEON_API/projects "{\"project\":{\"name\":\"$DBNAME\",\"region_id\":\"$NEON_REGION\",\"pg_version\":17}}")
fi
case "$(echo "$R" | code)" in 200|201) ;; *) die "Neon refused: $(echo "$R" | code) $(echo "$R" | body | json 'o.message' | cut -c1-200). A free account holds a limited number of projects: delete an old drill there.";; esac
NEON_ID=$(echo "$R" | body | json 'o.project.id'); NEON_DB=$(echo "$R" | body | json 'o.connection_uris[0].connection_parameters.database'); NEON_ROLE=$(echo "$R" | body | json 'o.connection_uris[0].connection_parameters.role')
[ -n "$NEON_ID" ] || die "Neon gave no project id"
save NEON_ID "$NEON_ID"; save NEON_DB "$NEON_DB"; save NEON_ROLE "$NEON_ROLE"; log "   Neon project $NEON_ID, database $NEON_DB"
fi
NEON_ID="${NEON_ID:-$(load NEON_ID)}"; NEON_DB="${NEON_DB:-$(load NEON_DB)}"; NEON_ROLE="${NEON_ROLE:-$(load NEON_ROLE)}"
if [ "$FROM" -le 5 ] && [ -n "$NEON_ID" ]; then
  [ -n "${NEON_API_KEY:-}" ] || ask_secret NEON_API_KEY "Neon API key (hidden)"
  DIRECT_URL=$(neon_uri "$NEON_ID" "$NEON_DB" "$NEON_ROLE" false); POOLED_URL=$(neon_uri "$NEON_ID" "$NEON_DB" "$NEON_ROLE" true)
  [ -n "$DIRECT_URL" ] && [ -n "$POOLED_URL" ] || die "Neon gave no address for project $NEON_ID"
  # psql and pg_restore get the address in their environment, never on the command line.
  eval "$(DIRECT_URL="$DIRECT_URL" node -e 'const u=new URL(process.env.DIRECT_URL);const q=(s)=>"\x27"+s.replace(/\x27/g,"\x27\\\x27\x27")+"\x27";for(const [k,v] of [["PGHOST",u.hostname],["PGPORT",u.port||"5432"],["PGUSER",decodeURIComponent(u.username)],["PGPASSWORD",decodeURIComponent(u.password)],["PGDATABASE",decodeURIComponent(u.pathname.slice(1))]])console.log(`export ${k}=${q(v)}`);console.log("export PGSSLMODE="+q(u.searchParams.get("sslmode")||"require"))')"
fi
if [ "$FROM" -le 3 ]; then
  for i in $(seq 30); do psql -qAtc 'SELECT 1' >/dev/null 2>&1 && break; sleep 4; done
  psql -qAtc 'SELECT 1' >/dev/null 2>&1 || die "the new database doesn't answer"
  [ -s "$WORK/db.dump" ] || die "the unlocked backup is gone (it is deleted when the script ends): start at step 2"
  log "   restoring (pg_restore, 4 at a time)..."
  pg_restore --no-owner --no-privileges --jobs=4 --dbname="$PGDATABASE" "$WORK/db.dump" > "$WORK/restore.txt" 2>&1; RC=$?
  ERRS=$(grep -c '^pg_restore: error' "$WORK/restore.txt" || true); [ "$RC" = 0 ] || log "   pg_restore said $ERRS errors (often harmless settings of a newer version); the counts decide:"
  grep '^pg_restore: error' "$WORK/restore.txt" | head -5 | cut -c1-160 >&2 # on the screen only: they can quote rows, and the log is kept
  GOT=$(psql -qAtc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'"); WANT=$(load TABLES)
  SCHEMA_OK=$(psql -qAtc "SELECT count(*) FROM settings WHERE key = 'schema'" 2>/dev/null || echo 0)
  log "   tables: $GOT of $WANT; schema version row: $SCHEMA_OK"
  for t in people messages projects payments proposals; do log "     $t: $(psql -qAtc "SELECT count(*) FROM $t" 2>/dev/null || echo '?') rows"; done
  [ "$GOT" -ge "${WANT:-1}" ] && [ "$SCHEMA_OK" = 1 ] || die "the restore is incomplete"
  if [ "$DRILL" = 1 ]; then
    # A drill holds a copy of real people. Every address but Alex's own becomes one that can't receive mail, so nothing the copy does reaches a client.
    ask_plain DRILL_ADMIN "Your admin address for the drill's sign-in and test email"
    psql -q -v ON_ERROR_STOP=1 -v keep="$(printf '%s' "$DRILL_ADMIN" | tr 'A-Z' 'a-z')" > /dev/null <<'SQL' || die "the drill copy could not be made safe"
SELECT set_config('drill.keep', :'keep', false);
DO $$ DECLARE r record; keep text := current_setting('drill.keep'); BEGIN
  FOR r IN SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND column_name ~* '(email|sent_to|recipient)' AND data_type IN ('text', 'character varying', 'ARRAY') LOOP
    IF r.data_type = 'ARRAY' THEN
      EXECUTE format('UPDATE %I SET %I = ARRAY(SELECT CASE WHEN lower(x) = %L THEN x ELSE ''drill+'' || md5(x) || ''@example.invalid'' END FROM unnest(%I) x) WHERE %I IS NOT NULL', r.table_name, r.column_name, keep, r.column_name, r.column_name);
    ELSE
      EXECUTE format('UPDATE %I SET %I = ''drill+'' || md5(%I) || ''@example.invalid'' WHERE %I IS NOT NULL AND %I <> '''' AND lower(%I) <> %L', r.table_name, r.column_name, r.column_name, r.column_name, r.column_name, r.column_name, keep);
    END IF;
  END LOOP;
END $$;
SQL
    log "   drill copy made safe: every address column but $DRILL_ADMIN's (email, sent_to, recipients) now ends in @example.invalid"
  fi
  rm -f "$WORK/db.dump"
  done_step
fi

# ---------------------------------------------------------------- 4
URL="$(load URL)"; URL="${URL:-https://$PROJECT.vercel.app}"; [ "$DRILL" = 0 ] && TARGET="$SITE" || TARGET="$URL"; [ -n "${TEST_TARGET:-}" ] && TARGET="$TEST_TARGET"
if [ "$FROM" -le 4 ]; then
step 4 "the site's settings on Vercel (project $PROJECT)"
vercel whoami >/dev/null 2>&1 || { log "   sign in to Vercel in the browser that opens"; vercel login < "$TTY" || die "not signed in to Vercel"; }
SRC="$WORK/site"; rm -rf "$SRC"; mkdir -p "$SRC"; git archive origin/main | tar -x -C "$SRC" || die "git archive failed"
if [ "$DRILL" = 1 ]; then
  # A drill has no crons: the daily check and the reminders never run on the copy.
  node -e 'const f=process.argv[1],j=JSON.parse(require("fs").readFileSync(f,"utf8"));delete j.crons;require("fs").writeFileSync(f,JSON.stringify(j,null,2))' "$SRC/vercel.json"
fi
(cd "$SRC" && vercel link --yes --project "$PROJECT" > "$WORK/link.txt" 2>&1) || { cat "$WORK/link.txt" | tail -5; die "vercel link failed"; }
# The settings: from your file, or pasted at a hidden prompt (NAME=value lines, then a line END).
if [ -n "$ENV_FILE" ]; then [ -f "$ENV_FILE" ] || die "no file $ENV_FILE"; PASTE=$(cat "$ENV_FILE")
elif [ "$DRILL" = 0 ]; then printf 'Paste the site settings (NAME=value lines from Bitwarden "gerz.dev env"), then a line END. Nothing shows:\n' > "$SAY"; stty -echo < "$TTY" 2>/dev/null; PASTE=''; while IFS= read -r l < "$TTY"; do [ "$l" = END ] && break; PASTE="$PASTE$l
"; done; stty echo < "$TTY" 2>/dev/null; printf '\n' > "$SAY"
else PASTE=''; fi
while IFS= read -r l; do
  l="${l%$'\r'}"; case "$l" in ''|'#'*) continue;; esac
  k="${l%%=*}"; v="${l#*=}"; k="${k#export }"; k="$(printf '%s' "$k" | tr -d ' ')"
  case "$v" in \"*\") v="${v#\"}"; v="${v%\"}";; \'*\') v="${v#\'}"; v="${v%\'}";; esac
  printf '%s' "$k" | grep -qE '^[A-Z][A-Z0-9_]{0,60}$' && printf -v "ENVV_$k" '%s' "$v"
done <<EOF
$PASTE
EOF
unset PASTE
setenv() { local k="$1" v="$2"; (cd "$SRC" && vercel env rm "$k" production --yes > /dev/null 2>&1; printf '%s' "$v" | vercel env add "$k" production > /dev/null 2>&1) || die "vercel env add $k failed"; }
SET=''; SKIPPED=''
if [ "$DRILL" = 1 ]; then
  ask_plain DRILL_ADMIN "Your admin address for the drill's sign-in and test email"
  ask_secret ENVV_RESEND_API_KEY "Resend API key, for the drill's sign-in code and test email (hidden)"
  ENVV_ADMIN_EMAIL="$DRILL_ADMIN"; ENVV_SECRET=$(rand); ENVV_ADS_TOKEN=$(rand); ENVV_WATCH_SITE="$URL"
  for k in DATABASE_URL SECRET ADMIN_EMAIL RESEND_API_KEY ADS_TOKEN WATCH_SITE; do v="ENVV_$k"; [ "$k" = DATABASE_URL ] && v=POOLED_URL; setenv "$k" "${!v}"; SET="$SET $k"; done
  log "   a drill sends nothing to anybody: no card keys, no WhatsApp, Instagram, OpenAI or provider keys"
else
  while read -r k kind rest; do
    case "$k" in ''|'#'*) continue;; esac
    case "$kind" in
      auto) setenv DATABASE_URL "$POOLED_URL"; SET="$SET DATABASE_URL";;
      need|opt) v="ENVV_$k"; if [ -n "${!v:-}" ]; then setenv "$k" "${!v}"; SET="$SET $k"; elif [ "$kind" = need ]; then ask_secret "ENVV_$k" "$k, $rest (hidden)"; setenv "$k" "${!v}"; SET="$SET $k"; else SKIPPED="$SKIPPED $k"; fi;;
    esac
  done < scripts/env-checklist.txt
fi
log "   set:$SET"; [ -n "$SKIPPED" ] && log "   not in your settings, so off for now (set them in Vercel later if they were on):$SKIPPED"
save PROJECT "$PROJECT"
done_step
fi

# ---------------------------------------------------------------- 5
if [ "$FROM" -le 5 ]; then
step 5 "deploy the site on Vercel ($COMMIT)"
SRC="$WORK/site"; [ -d "$SRC/.vercel" ] || die "the linked folder is gone: start at step 4"
(cd "$SRC" && vercel deploy --prod --yes > "$WORK/deploy.txt" 2>"$WORK/deploy-err.txt") || { tail -15 "$WORK/deploy-err.txt" | tee -a "$LOG"; die "the deploy failed"; }
D=$(grep -oE 'https://[a-z0-9.-]+\.vercel\.app' "$WORK/deploy.txt" | tail -1); log "   deployed: $D"
# The project's own address (the deployment's is behind Vercel's sign-in): the shortest *.vercel.app alias.
A=$(cd "$SRC" && vercel inspect "$D" 2>&1 | grep -oE 'https://[a-z0-9.-]+\.vercel\.app' | grep -vxF "$D" | awk '{ print length($0), $0 }' | sort -n | head -1 | cut -d' ' -f2)
[ -n "$A" ] && URL="$A"; [ "$DRILL" = 1 ] && TARGET="${TEST_TARGET:-$URL}"; save URL "$URL"; log "   the project's address: $URL"
if [ "$DRILL" = 0 ]; then
  (cd "$SRC" && vercel domains add "$LIVE_DOMAIN" "$PROJECT" > /dev/null 2>&1; vercel domains add "www.$LIVE_DOMAIN" "$PROJECT" > /dev/null 2>&1) || true
  log "   www.$LIVE_DOMAIN and $LIVE_DOMAIN added to the project (if Vercel says they belong to another project, move them there in Vercel's dashboard)"
fi
UP="${TEST_TARGET:-$URL}"; for i in $(seq 40); do curl -fsS --max-time 10 -o /dev/null "$UP/robots.txt" && break; sleep 3; done
curl -fsS --max-time 10 -o /dev/null "$UP/robots.txt" || die "$UP doesn't answer"
done_step
fi

# ---------------------------------------------------------------- 6
cf() { api CF_TOKEN "$1" "$CF_API$2" "${3:-}"; }
# The one place that writes DNS. A drill can't reach it.
cf_write() { [ "$DRILL" = 1 ] && { log "   BUG: a drill tried to write DNS; refused"; exit 3; }; cf "$@"; }
if [ "$FROM" -le 6 ]; then
step 6 "DNS at Cloudflare$([ "$DRILL" = 1 ] && echo ', read only in a drill')"
Z=$(cf GET "/zones?name=$LIVE_DOMAIN"); ZONE=$(echo "$Z" | body | json 'o.result[0].id')
[ -n "$ZONE" ] || die "the token can't see the zone $LIVE_DOMAIN ($(echo "$Z" | code)). Is gerz.dev's DNS on Cloudflare? (RECOVERY.md, prepare once)"
for name in "$LIVE_DOMAIN" "www.$LIVE_DOMAIN"; do
  RECS=$(cf GET "/zones/$ZONE/dns_records?name=$name" | body)
  { echo "$RECS" | json 'o.result.filter(r=>["A","AAAA","CNAME"].includes(r.type)).map(r=>r.id+" "+r.type+" "+r.content+" "+r.ttl+" "+r.proxied).join("\n")'; echo; } > "$WORK/dns-$name.txt" # the last line needs its newline, or read skips it
  grep . "$WORK/dns-$name.txt" | sed "s/^/   now $name: /" | tee -a "$LOG"
  if [ "$name" = "$LIVE_DOMAIN" ]; then WANT_T=A; WANT_C="$VERCEL_A"; else WANT_T=CNAME; WANT_C="$VERCEL_CNAME"; fi
  if [ "$DRILL" = 1 ]; then log "   would set $name to $WANT_T $WANT_C (TTL 60, DNS only). Not done: drill."; continue; fi
  cp "$WORK/dns-$name.txt" "$REPO/.recovery/dns-before-$name-$STAMP.txt"
  first=1
  while read -r id type content ttl proxied; do
    [ -n "$id" ] || continue
    if [ "$first" = 1 ] && [ "$type" = "$WANT_T" ]; then
      R=$(cf_write PATCH "/zones/$ZONE/dns_records/$id" "{\"content\":\"$WANT_C\",\"ttl\":60,\"proxied\":false}"); [ "$(echo "$R" | code)" = 200 ] || die "Cloudflare refused the change of $name: $(echo "$R" | body | cut -c1-200)"; first=0
    else R=$(cf_write DELETE "/zones/$ZONE/dns_records/$id"); [ "$(echo "$R" | code)" = 200 ] || die "Cloudflare refused to remove $type $name"; fi
  done < "$WORK/dns-$name.txt"
  if [ "$first" = 1 ]; then R=$(cf_write POST "/zones/$ZONE/dns_records" "{\"type\":\"$WANT_T\",\"name\":\"$name\",\"content\":\"$WANT_C\",\"ttl\":60,\"proxied\":false}"); [ "$(echo "$R" | code)" = 200 ] || die "Cloudflare refused the new record for $name: $(echo "$R" | body | cut -c1-200)"; fi
  log "   $name -> $WANT_T $WANT_C (the old records are in .recovery/dns-before-$name-$STAMP.txt, for the way back)"
done
if [ "$DRILL" = 0 ]; then
  log "   waiting for Vercel's certificate and for DNS (usually 1 to 10 minutes)..."
  for i in $(seq 60); do curl -fsS --max-time 10 -o /dev/null "$SITE/robots.txt" 2>/dev/null && [ "$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "$SITE/api/portal/me")" = 401 ] && break; sleep 10; done
fi
done_step
fi

# ---------------------------------------------------------------- 7
step 7 "the checks, against $TARGET"
for p in / /build "/build?utm_campaign=Booking-sites" "/build?utm_campaign=App-ideas" /prices /call /privacy /admin /login /robots.txt /sitemap.xml; do
  c=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$TARGET$p"); check "page $p" "$([ "$c" = 200 ] && echo 1)" "($c)"
done
c=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$TARGET/api/portal/me"); check "the server answers (/api/portal/me 401)" "$([ "$c" = 401 ] && echo 1)" "($c)"
# Admin sign-in, which is also the email test: the code goes to Alex's inbox through Resend.
ADMIN="${DRILL_ADMIN:-${ENVV_ADMIN_EMAIL:-}}"; ADMIN="${ADMIN%%,*}"; [ -n "$ADMIN" ] || ask_plain ADMIN "Your admin address"
c=$(curl -sS --max-time 30 -c "$WORK/jar" -b "$WORK/jar" -o /dev/null -w '%{http_code}' -H "origin: $TARGET" -H 'content-type: application/json' --data-binary "{\"email\":\"$ADMIN\"}" "$TARGET/api/sign-in/code")
check "sign-in code asked for $ADMIN" "$([ "$c" = 200 ] && echo 1)" "($c)"
ask_plain SIGNIN_CODE "The 6-digit code from the email to $ADMIN (this is the email test)"
c=$(curl -sS --max-time 30 -c "$WORK/jar" -b "$WORK/jar" -o /dev/null -w '%{http_code}' -H "origin: $TARGET" -H 'content-type: application/json' --data-binary "{\"code\":\"$SIGNIN_CODE\"}" "$TARGET/api/sign-in")
check "the email arrived and the code signs in" "$([ "$c" = 200 ] && echo 1)" "($c)"
c=$(curl -sS --max-time 30 -b "$WORK/jar" -o /dev/null -w '%{http_code}' "$TARGET/api/admin/today"); check "the admin opens (admin/today)" "$([ "$c" = 200 ] && echo 1)" "($c)"
# A Stripe message, signed with the webhook secret like Stripe signs it. Its type is one the site ignores, so it changes nothing but the list of messages heard.
if [ "$DRILL" = 0 ]; then
  [ -n "${ENVV_STRIPE_WEBHOOK_SECRET:-}" ] || ask_secret ENVV_STRIPE_WEBHOOK_SECRET "STRIPE_WEBHOOK_SECRET, to sign the test message (hidden)"
  LIVEMODE=true; case "${ENVV_STRIPE_SECRET_KEY:-}" in sk_test_*|rk_test_*) LIVEMODE=false;; esac
  NOW=$(date +%s); printf '{"id":"evt_recovery_%s","object":"event","type":"gerz.recovery.check","livemode":%s,"created":%s,"data":{"object":{"id":"recovery_check"}}}' "$NOW" "$LIVEMODE" "$NOW" > "$WORK/event.json"
  SIG=$(W="$ENVV_STRIPE_WEBHOOK_SECRET" node -e 'const fs=require("fs"),c=require("crypto"),[f,t]=process.argv.slice(1);process.stdout.write("t="+t+",v1="+c.createHmac("sha256",process.env.W).update(t+"."+fs.readFileSync(f,"utf8")).digest("hex"))' "$WORK/event.json" "$NOW")
  c=$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' -H "stripe-signature: $SIG" -H 'content-type: application/json' --data-binary @"$WORK/event.json" "$TARGET/api/stripe")
  check "a signed Stripe message is taken (/api/stripe)" "$([ "$c" = 200 ] && echo 1)" "($c)"
else
  c=$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary '{}' "$TARGET/api/stripe")
  check "Stripe's address answers; a drill has no card keys, so it says not connected" "$([ "$c" = 503 ] && echo 1)" "($c, 503 expected)"
fi
# The Google Ads script's call, with its key, as it comes every hour.
AT="${ENVV_ADS_TOKEN:-}"; [ -n "$AT" ] || ask_secret AT "ADS_TOKEN (hidden)"
c=$(printf 'url = "%s/api/ads?token=%s"\n' "$TARGET" "$AT" | curl -sS --max-time 60 -K - -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary '{}')
check "the Google Ads script's call is taken (/api/ads)" "$([ "$c" = 200 ] && echo 1)" "($c)"
c=$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' -H 'content-type: application/json' --data-binary '{}' "$TARGET/api/ads?token=wrong")
check "a wrong ads key is refused" "$([ "$c" = 401 ] && echo 1)" "($c)"
done_step

log ""
log "== Finished in $(mins "$T0"), $FAILS check(s) failed. Log: $LOG"
if [ "$DRILL" = 1 ]; then
  log "   Drill: write the total time and anything slow into RECOVERY.md's drill table."
  ask_plain CLEAN "Delete the drill database at Neon and the Vercel project $PROJECT now? (yes/no)" yes
  if [ "$CLEAN" = yes ]; then
    R=$(api NEON_API_KEY DELETE "$NEON_API/projects/$NEON_ID"); log "   Neon $NEON_ID deleted ($(echo "$R" | code))"
    vercel project rm "$PROJECT" < "$TTY" || log "   remove $PROJECT in Vercel's dashboard"
    rm -f "$STATE"
  fi
else
  log "   Next, by hand (RECOVERY.md, after the switch):"
  log "   1. Stripe: Developers, Webhooks, the gerz.dev endpoint: resend the events since the backup's time (shown in step 2). The site ignores ones it already has."
  log "   2. Resend, ImprovMX and WhatsApp: read what came in since the backup's time and answer it in the admin."
  log "   3. Upgrade Vercel to Pro and Neon to Launch if the free limits show (Vercel's terms ask for Pro for a business)."
  log "   4. Tell Alex's queue (QUEUE.md) and keep this log."
fi
[ "$FAILS" = 0 ]
