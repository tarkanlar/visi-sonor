#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
stage="$(mktemp -d mac/.check.XXXXXX)"
trap 'rm -r "$stage"' EXIT
plutil -lint mac/Info.plist
xcrun swiftc mac/VisiSonorWindow.swift mac/Trackpad.swift mac/ForcePad.swift mac/Checks.swift -o "$stage/check"
if [[ -s dist/index.html ]]; then
    "$stage/check" "$PWD/dist/index.html"
else
    "$stage/check"
    echo "Run npm run build first to include the full Visi-Sonor instrument."
fi
