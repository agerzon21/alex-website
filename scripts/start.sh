#!/bin/bash
# Makes the folder for a new project from the starter kit, with the brief from the admin in it.
# The admin ("Start building") saves the brief in Downloads and copies the whole command:
#   bash ~/Documents/Projects/AlexWebsite/scripts/start.sh reyes-bakery-brief-mj8k2x1p.md [another-folder-name]
# It reads that one file and nothing else of a client, needs no key and no internet, and never changes a folder that is already there.
set -u; export LC_ALL=C
stop() { printf '\nNothing was changed. %s\n' "$1" >&2; exit 1; }
file="${1:-}"; [[ "$file" =~ ^([a-z0-9][a-z0-9-]*)-brief-[a-z0-9]+\.md$ ]] || stop 'Copy the command from the admin: the project, Start building.'
name="${2:-${BASH_REMATCH[1]}}"; [[ "$name" =~ ^[a-z0-9][a-z0-9-]*$ ]] || stop 'A folder name can have small letters, numbers and - in it.'
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; kit="$repo/docs/redesign/starter"; to="$(dirname "$repo")/$name"; brief="$HOME/Downloads/$file"
[ -f "$kit/package.json" ] || stop "The starter kit isn't at $kit."
[ -f "$brief" ] && [ ! -L "$brief" ] || stop "$file isn't in Downloads. Press the button in the admin again. If your browser saves somewhere else, move the file to Downloads."
start="$(head -c 24 "$brief" 2>/dev/null)" || stop 'Terminal may not read Downloads. Allow it in System Settings, Privacy & Security, Files and Folders.'
[ "$start" = 'You are going to build "' ] || stop "$file isn't a brief from the admin."
mkdir "$to" 2>/dev/null || stop "There is already something called $name in $(dirname "$to"). For another name, put it at the end of the command, after a space."
# From here on the folder is ours, so a copy that breaks off can be taken away again.
if ! cp -R "$kit/." "$to/" || ! cp "$brief" "$to/$name-brief.md"; then rm -rf "$to"; stop "The copy didn't work. Is the disk full?"; fi
rm -f "$brief" # It holds a client's own words, so one copy is enough.
cat <<END

Done: $to

Open Claude Code in that folder and say:
  This folder is made from my starter. Read CLAUDE.md first, then $name-brief.md, and begin with its first steps.

The brief is in there too, and no longer in Downloads. It stays on this Mac: git leaves it out.
END
