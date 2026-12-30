#!/bin/bash
set -euo pipefail

fail() { echo "$*" >&2; exit 1; }
[[ $# -le 2 ]] || fail 'Usage: bash mac/dmg.sh [source.app [destination.dmg]]'
[[ "$(uname -s)" == Darwin ]] || fail 'Building the disk image requires macOS.'

root="$(cd "$(dirname "$0")/.." && pwd -P)"
app="${1:-$root/Visi-Sonor.app}"
destination="${2:-$root/release/Visi-Sonor.dmg}"
[[ -d "$app" && ! -L "$app" ]] || fail 'Run bash mac/build.sh --universal first.'
[[ "$destination" == *.dmg && ! -d "$destination" && ! -L "$destination" ]] ||
    fail 'Choose a .dmg file as the destination.'
app="$(cd "$app" && pwd -P)"
mkdir -p "$(dirname "$destination")"
output_dir="$(cd "$(dirname "$destination")" && pwd -P)"
destination="$output_dir/$(basename "$destination")"
[[ "$destination" != "$app/"* ]] || fail 'Choose a destination outside the app bundle.'
cd "$root"

verify_app() {
    local bundle="$1" arch
    [[ "$(plutil -extract CFBundleIdentifier raw "$bundle/Contents/Info.plist")" == app.pumpit.visisonor ]] ||
        fail 'Expected a Visi-Sonor application.'
    codesign --verify --strict --all-architectures "$bundle"
    for arch in arm64 x86_64; do
        xcrun lipo "$bundle/Contents/MacOS/Visi-Sonor" -verify_arch "$arch"
        codesign -dv --arch "$arch" "$bundle" 2>&1 | grep -x 'Signature=adhoc' >/dev/null ||
            fail "Expected an ad hoc signature for $arch."
    done
}
verify_app "$app"

if [[ -x release/dmg-tools/bin/dmgbuild ]] &&
   [[ "$(release/dmg-tools/bin/dmgbuild --version)" == 'dmgbuild 2.0.0' ]]; then
    builder=(release/dmg-tools/bin/dmgbuild)
elif command -v uvx >/dev/null; then
    builder=(uvx --from dmgbuild==2.0.0 dmgbuild)
else
    fail 'Install uvx or install dmgbuild==2.0.0 in a virtual environment at release/dmg-tools.'
fi

# Stage next to the destination so a failed build leaves the previous image intact.
work="$(mktemp -d "$output_dir/.visi-sonor.XXXXXX")"
volume="$work/volume"
cleanup() {
    if [[ -d "$volume" ]] && ! rmdir "$volume" 2>/dev/null; then
        hdiutil detach -quiet "$volume" || return
    fi
    rm -r "$work"
}
trap cleanup EXIT

xcrun swift mac/dmg-background.swift "$work/background.png"
[[ -s "$work/background.png" && -s "$work/background@2x.png" ]] ||
    fail 'Missing 1x or 2x disk image artwork.'
image="$work/Visi-Sonor.dmg"
"${builder[@]}" -s mac/dmg-settings.py -D "app=$app" -D "background=$work/background.png" \
    "Visi-Sonor" "$image"

hdiutil verify -quiet "$image"
hdiutil attach -quiet -readonly -nobrowse -noautoopen -mountpoint "$volume" "$image"
[[ "$(readlink "$volume/Applications")" == /Applications ]] || fail 'Invalid Applications link.'
[[ -s "$volume/.background.tiff" && -s "$volume/.DS_Store" ]] || fail 'Missing Finder layout.'
verify_app "$volume/Visi-Sonor.app"
hdiutil detach -quiet "$volume"
mv -f "$image" "$destination"
echo "Verified $destination"
shasum -a 256 "$destination"
