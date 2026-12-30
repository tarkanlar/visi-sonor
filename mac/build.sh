#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --universal ) ]]; then
    echo 'Usage: bash mac/build.sh [--universal]' >&2
    exit 2
fi
if [[ "$(uname -s)" != Darwin ]]; then
    echo 'Visi-Sonor.app requires macOS.' >&2
    exit 1
fi
if ! xcode-select -p >/dev/null 2>&1 || ! xcrun --sdk macosx --find swiftc >/dev/null 2>&1; then
    echo 'Install the Xcode Command Line Tools with xcode-select --install and run this again.' >&2
    exit 1
fi

for input in dist/index.html dist/NOTICES.txt; do
    if [[ ! -s "$input" ]]; then
        echo "Missing $input. Run npm run build first." >&2
        exit 1
    fi
done
stage="$(mktemp -d mac/.build.XXXXXX)"
cleanup() {
    if [[ -d "$stage/previous.app" && -d "$stage/Visi-Sonor.app" ]]; then
        if [[ -e Visi-Sonor.app || -L Visi-Sonor.app ]] || ! mv "$stage/previous.app" Visi-Sonor.app; then
            echo "Your previous build is preserved in $stage/previous.app." >&2
            return
        fi
    fi
    rm -r "$stage"
}
trap cleanup EXIT
contents="$stage/Visi-Sonor.app/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources"
minimum="$(plutil -extract LSMinimumSystemVersion raw mac/Info.plist)"
executable="$contents/MacOS/Visi-Sonor"
compile_slice() {
    xcrun swiftc -O -module-name VisiSonor -file-prefix-map "$PWD=." \
        -target "$1-apple-macosx$minimum" -o "$2" \
        mac/VisiSonor.swift mac/VisiSonorWindow.swift mac/Trackpad.swift mac/ForcePad.swift
}
if [[ "${1:-}" == --universal ]]; then
    compile_slice arm64 "$stage/arm64"
    compile_slice x86_64 "$stage/x86_64"
    xcrun lipo -create "$stage/arm64" "$stage/x86_64" -output "$executable"
    xcrun lipo "$executable" -verify_arch arm64
    xcrun lipo "$executable" -verify_arch x86_64
else
    compile_slice "$(uname -m)" "$executable"
fi
cp mac/Info.plist "$contents/Info.plist"
cp dist/index.html dist/NOTICES.txt "$contents/Resources/"
for movie in dist/{performance,solo,scene}.mp4; do
    if [[ -s "$movie" ]]; then cp "$movie" "$contents/Resources/"; fi
done
if [[ -s assets/Visi-Sonor.icns ]]; then
    cp assets/Visi-Sonor.icns "$contents/Resources/"
else
    plutil -remove CFBundleIconFile "$contents/Info.plist"
fi
codesign --force --sign - "$stage/Visi-Sonor.app"
codesign --verify --strict --all-architectures "$stage/Visi-Sonor.app"
if [[ -e Visi-Sonor.app || -L Visi-Sonor.app ]]; then
    if [[ -L Visi-Sonor.app || ! -x Visi-Sonor.app/Contents/MacOS/Visi-Sonor ]] ||
       [[ "$(plutil -extract CFBundleIdentifier raw Visi-Sonor.app/Contents/Info.plist 2>/dev/null)" != app.pumpit.visisonor ]]; then
        echo "Refusing to replace an unexpected Visi-Sonor.app. Move it aside and try again." >&2
        exit 1
    fi
    mv Visi-Sonor.app "$stage/previous.app"
fi
mv "$stage/Visi-Sonor.app" Visi-Sonor.app
echo "Built $PWD/Visi-Sonor.app"
