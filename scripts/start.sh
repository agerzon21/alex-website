#!/bin/bash
# Makes the folder for a new project from a starter kit, with the brief from the admin in it. The brief says which kit: the one for websites or the one for apps.
# The admin ("Start building") saves the brief in Downloads and copies the whole command:
#   bash ~/Documents/Projects/AlexWebsite/scripts/start.sh reyes-bakery-brief-mj8k2x1p.md [another-folder-name]
# It reads that one file and nothing else of a client, needs no key and no internet, and never changes a folder that is already there.
set -u; export LC_ALL=C
stop() { printf '\nNothing was changed. %s\n' "$1" >&2; exit 1; }
file="${1:-}"; [[ "$file" =~ ^([a-z0-9][a-z0-9-]*)-brief-[a-z0-9]+\.md$ ]] || stop 'Copy the command from the admin: the project, Start building.'
name="${2:-${BASH_REMATCH[1]}}"; [[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || stop 'A folder name can have small letters, numbers and - in it.'
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; to="$(dirname "$repo")/$name"; brief="$HOME/Downloads/$file"
[ -f "$brief" ] && [ ! -L "$brief" ] || stop "$file isn't in Downloads. Press the button in the admin again. If your browser saves somewhere else, move the file to Downloads."
start="$(head -c 24 "$brief" 2>/dev/null)" || stop 'Terminal may not read Downloads. Allow it in System Settings, Privacy & Security, Files and Folders.'
[ "$start" = 'You are going to build "' ] || stop "$file isn't a brief from the admin."
# The first such line is the admin's own: it stands before anything a client wrote, and their lines start with ">".
kind=website; [ "$(grep -m 1 '^- Starter kit: ' "$brief")" = '- Starter kit: app' ] && kind=app
kit="$repo/docs/redesign/starter"; say='This folder is made from my starter.'; [ $kind = app ] && kit="$kit-app" && say='This folder is made from my starter for apps.'
[ -f "$kit/package.json" ] || stop "The starter kit isn't at $kit."
mkdir "$to" 2>/dev/null || stop "There is already something called $name in $(dirname "$to"). For another name, put it at the end of the command, after a space."
# From here on the folder is ours, so a copy that breaks off can be taken away again.
if ! cp -R "$kit/." "$to/" || ! cp "$brief" "$to/$name-brief.md"; then rm -rf "$to"; stop "The copy didn't work. Is the disk full?"; fi
# These are for Alex: prices, hours, open questions. The folder becomes the client's, so they don't go along. Nor does what was only built to try the kit.
rm -rf "$to/GUIDE.md" "$to/PARTS.md"; [ $kind = app ] && rm -rf "$to/SCOPE.md" "$to/QUESTIONS.md" "$to/node_modules" "$to/.expo" "$to/dist" "$to/shots"
rm -f "$brief" # It holds a client's own words, so one copy is enough.
# What the client sent was downloaded together with the brief, under the same name. Safari unpacks it by itself. A large one may still be on its way.
files="${brief%.md}-files"; for i in $(seq 60); do compgen -G "$files*.crdownload" >/dev/null || compgen -G "$files*.download" >/dev/null || break; [ "$i" = 1 ] && echo 'Waiting for their files to finish downloading...'; sleep 1; done
sent=''; into="$to/from-client"
if [ -d "$files" ] && [ ! -L "$files" ]; then mv "$files" "$into" && sent=yes
elif [ -f "$files.zip" ] && [ ! -L "$files.zip" ]; then
  if ! unzip -Z1 "$files.zip" | grep -qE '(^|/)\.\.(/|$)|^/' && ditto -x -k "$files.zip" "$into" 2>/dev/null; then rm -f "$files.zip"; sent=yes; else rm -rf "$into"; fi
fi
grep -qx 'from-client' "$to/.gitignore" 2>/dev/null || echo 'from-client' >> "$to/.gitignore"
if [ -n "$sent" ]; then sent="
What the client sent is in from-client."; elif grep -q '^Received so far' "$to/$name-brief.md"; then sent="
Their files are NOT in it yet. In the admin: the project, Files, Download. Unpack that into $into"; fi
cat <<END

Done: $to

Open Claude Code in that folder and say:
  $say Read CLAUDE.md first, then $name-brief.md, and begin with its first steps.

The brief is in there too, and no longer in Downloads. It stays on this Mac: git leaves it out.$sent
END
