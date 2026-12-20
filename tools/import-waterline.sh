#!/bin/bash
# Copies Waterline's privacy and support texts, and makes web versions of its pictures.
# Run it again after one of them changed in the Waterline repository, then run build.py:
#   tools/import-waterline.sh [path to the Waterline repository]
# It only reads from that repository. It uses sips, which is part of macOS. The pictures are JPEG on
# purpose: Chrome shows nothing for the large AVIF files that sips makes.
set -euo pipefail
repo="${1:-$HOME/Developer/Waterline}"
shots="$repo/AppStore/Screenshots"
out="$(cd "$(dirname "$0")/.." && pwd)/apps/waterline"
quality=80
mkdir -p "$out/screens"

# The texts, word for word. The Waterline repository stays their original. Nothing is copied unless all three are there,
# and none of them is older than the website's own text: compare the date at the top, and bring the original up to date first.
texts="$repo/Waterline build package/website"
for pair in privacy-policy:privacy support:support terms:terms; do
    original="$texts/${pair%%:*}.md"
    copy="$out/${pair##*:}.md"
    if [ ! -f "$original" ]; then
        echo "Stopped, nothing was changed: $original is missing." >&2
        exit 1
    fi
    if [ -f "$copy" ] && [ "$copy" -nt "$original" ] && ! cmp -s "$original" "$copy" && [ "${2:-}" != "--replace" ]; then
        echo "Stopped, nothing was changed: the website's $(basename "$copy") was changed after the original." >&2
        echo "Compare them, bring the original up to date, and run this again. --replace as the second argument skips this check." >&2
        diff "$original" "$copy" >&2 || true
        exit 1
    fi
done
cp "$texts/privacy-policy.md" "$out/privacy.md"
cp "$texts/support.md" "$out/support.md"
cp "$texts/terms.md" "$out/terms.md"

# The pictures with their captions, for the gallery. pro-screen-for-review.png is for Apple only.
shrink() { # <device> <width>
    mkdir -p "$out/screenshots/$1"
    for file in "$shots/$1"/*.png; do
        sips -s format jpeg -s formatOptions $quality --resampleWidth "$2" "$file" \
            --out "$out/screenshots/$1/$(basename "$file" .png).jpg" >/dev/null
    done
}
shrink iphone 880
shrink ipad 1120
shrink mac 1800

# The Apple Watch pictures are drawn again at twice the App Store's size, which is too small for a sharp picture here.
drawn="$(mktemp -d)"
"$repo/AppStore/make-watch-pictures.sh" "$drawn" 832
mkdir -p "$out/screenshots/watch"
for file in "$drawn"/*.png; do
    sips -s format jpeg -s formatOptions 82 "$file" --out "$out/screenshots/watch/$(basename "$file" .png).jpg" >/dev/null
done
rm -r "$drawn"

# Only the screen inside the drawn iPhone (AppStore/frames.swift: 975 wide, 630 from the top).
# The website draws its own frame around it.
for file in "$shots"/iphone/*.png; do
    sips -c 2116 972 --cropOffset 631 174 -s format jpeg -s formatOptions $quality "$file" \
        --out "$out/screens/iphone-$(basename "$file" .png).jpg" >/dev/null
done

icon="$repo/Waterline build package/brand/icon/AppIcon-1024.png"
sips --resampleWidth 512 "$icon" --out "$out/icon.png" >/dev/null
sips --resampleWidth 180 "$icon" --out "$out/icon-180.png" >/dev/null
du -sh "$out"
