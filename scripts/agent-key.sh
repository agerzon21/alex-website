#!/bin/bash
# Keeps the read-only agent key in this Mac's Keychain, once. Make the key in the admin: Assistant, Agent access, Create read-only key. Then:
#   bash ~/Documents/Projects/AlexWebsite/scripts/agent-key.sh
# It asks for the key without showing it, and stores it as the Keychain item "gerz-agent-key". A key already there is replaced. It prints nothing secret.
# The key never stands on a command line, where other programs could see it (ps): it goes to the Keychain through security's own input.
# scripts/agent-get.sh reads it from there. To remove it: Keychain Access, search for gerz-agent-key, delete; and Switch off in the admin.
set -u; export LC_ALL=C
[ "$(uname)" = Darwin ] || { echo 'This is for a Mac, with its Keychain.' >&2; exit 1; }
IFS= read -r -s -p 'Paste the key from the admin, then press Return (nothing shows): ' KEY; echo
KEY="${KEY//[[:space:]]/}"
[[ "$KEY" =~ ^gzk_[A-Za-z0-9_-]{43}$ ]] || { unset KEY; echo "That isn't a key from the admin. They start with gzk_. Nothing was changed." >&2; exit 1; }
# security -i reads its command from the pipe, and printf is part of bash, so no process ever has the key among its arguments. The key has only letters, digits, _ and -.
# security -i says nothing in its exit code, so the item is read back to see that it is there.
printf 'add-generic-password -U -s gerz-agent-key -a gerz -l gerz-agent-key -j "Read-only key for the gerz.dev admin (scripts/agent-get.sh)" -w %s\n' "$KEY" | security -i >/dev/null 2>&1
if [ "$(security find-generic-password -s gerz-agent-key -a gerz -w 2>/dev/null)" = "$KEY" ]; then
  unset KEY; echo 'Saved in the Keychain as gerz-agent-key. Try it: bash scripts/agent-get.sh today'
else
  unset KEY; echo "The Keychain didn't take it. Is it locked? Unlock it and run this again." >&2; exit 1
fi
