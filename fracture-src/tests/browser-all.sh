#!/bin/bash
# The menus, then every chamber and secret way in Chrome, three at a time.
cd "$(dirname "$0")/.." || exit 1
printf '%s\n' menus "play --chamber=0" "play --chamber=1" "play --chamber=2" "play --chamber=3" "play --chamber=4" "play --chamber=5" "play --chamber=6" "play --chamber=7" "play --chamber=2 --secret" "play --chamber=3 --secret" "play --chamber=4 --secret" "play --chamber=5 --secret" "play --chamber=6 --secret" "play --chamber=7 --secret" | xargs -P 3 -I{} sh -c 'node tests/browser.mjs {} --quality=low'
