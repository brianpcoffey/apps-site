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

# The texts, word for word. The Waterline repository stays their original.
cp "$repo/Waterline build package/website/privacy-policy.md" "$out/privacy.md"
cp "$repo/Waterline build package/website/support.md" "$out/support.md"
cp "$repo/Waterline build package/website/terms.md" "$out/terms.md"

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
shrink watch 416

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
