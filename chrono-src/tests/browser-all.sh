#!/bin/bash
# The menus, then every room's solution in Chrome, four at a time.
cd "$(dirname "$0")/.." || exit 1
printf '%s\n' menus "music --timeout=110" "play --room=0 --fast" "play --room=1 --fast" "play --room=2 --fast" "play --room=3 --fast" "play --room=4 --fast" "play --room=5 --fast" "play --room=6 --fast" "play --room=7 --fast" | xargs -P 4 -I{} sh -c 'node tests/browser.mjs {}'
