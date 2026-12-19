#!/bin/bash
# Reads one admin page with the read-only agent key from the Keychain (scripts/agent-key.sh) and prints only its JSON:
#   bash scripts/agent-get.sh today            bash scripts/agent-get.sh 'people?find=rosa'        bash scripts/agent-get.sh admin/threads/12
# The pages a key may read are READS in server/agentkeys.ts; others answer 403. Without admin/ in front, it is put there.
# The key never stands on a command line (ps): curl takes the header from its input (-H @-), and printf is part of bash. It is never printed.
# GERZ_API=http://localhost:3230/api reads a server on this Mac instead of https://www.gerz.dev/api.
set -u; export LC_ALL=C
path="${1:-}"; path="${path#/}"; path="${path#api/}"
[[ "$path" =~ ^[A-Za-z0-9/_.?=\&%+,:-]+$ ]] || { echo 'Which page? For example: bash scripts/agent-get.sh today' >&2; exit 2; }
[[ "$path" == admin/* ]] || path="admin/$path"
base="${GERZ_API:-https://www.gerz.dev/api}"
[[ "$base" == https://www.gerz.dev/api || "$base" =~ ^http://(localhost|127\.0\.0\.1):[0-9]+/api$ ]] || { echo 'GERZ_API can only be https://www.gerz.dev/api or a server on this Mac.' >&2; exit 2; }
KEY="$(security find-generic-password -s gerz-agent-key -a gerz -w 2>/dev/null)" || { echo 'No key in the Keychain yet. Run scripts/agent-key.sh first.' >&2; exit 1; }
[[ "$KEY" =~ ^gzk_[A-Za-z0-9_-]{43}$ ]] || { unset KEY; echo "The Keychain item gerz-agent-key isn't a key from the admin. Run scripts/agent-key.sh again." >&2; exit 1; }
# No redirects (the header would go along), https only for the live site, and the answer as it is: the JSON, or the JSON error with a code above 0.
printf 'Authorization: Bearer %s\n' "$KEY" | curl -sS --fail-with-body --max-time 30 --max-redirs 0 -H @- -H 'Accept: application/json' "$base/$path"; code=$?
unset KEY; echo; exit $code
