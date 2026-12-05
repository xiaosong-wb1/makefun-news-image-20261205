#!/usr/bin/env bash
# render/build.sh -- screenshot render/page.html at 2x and audit the layout.
#
# Stage 1 renders the page with headless chromium into render/out/page@2x.png.
# Stage 2 asks the same page for its DOM: an inline audit script on the page
# reports overflowing elements and overlapping blocks into <pre id="audit">,
# and this script fails loudly unless both lists come back empty.
# Stage 3 hands the screenshot to finalize.py.
#
# No network access is needed; everything is local.

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out="$root/render/out"
mkdir -p "$out"

chrome="${CHROME:-$HOME/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome}"
if [[ ! -x "$chrome" ]]; then
  echo "build.sh: chromium not found at $chrome" >&2
  exit 1
fi

# headless chromium cannot create its default profile dir; always point it
# at a fresh throwaway one.
profile="$(mktemp -d "${TMPDIR:-/tmp}/chromium-profile.XXXXXX")"
trap 'rm -rf "$profile"' EXIT

flags=(
  --headless
  --no-sandbox
  --disable-gpu
  --hide-scrollbars
  --force-color-profile=srgb
  --font-render-hinting=none
  --disable-lcd-text
  --run-all-compositor-stages-before-draw
  --virtual-time-budget=4000
  --user-data-dir="$profile"
  --force-device-scale-factor=2
  --window-size=1024,1024
)

# Stage 1 -- the 2x screenshot.
"$chrome" "${flags[@]}" --screenshot="$out/page@2x.png" "file://$root/render/page.html"
echo "build.sh: screenshot $(stat -c%s "$out/page@2x.png") bytes"

# Stage 2 -- dump the DOM and read the audit JSON the page wrote.
"$chrome" "${flags[@]}" --dump-dom "file://$root/render/page.html" > "$out/dom.html"
python3 - "$out/dom.html" <<'PY'
import json, re, sys

html = open(sys.argv[1], encoding="utf-8").read()
match = re.search(r'<pre id="audit"[^>]*>\s*(\{.*?\})\s*</pre>', html, re.S)
if not match:
    sys.exit("build.sh: page did not write an audit block")
report = json.loads(match.group(1))
overflow, overlaps = report.get("overflow", []), report.get("overlaps", [])
print(f"build.sh: audit overflow={len(overflow)} overlaps={len(overlaps)}")
for item in overflow:
    print("  overflow:", item)
for item in overlaps:
    print("  overlap:", item)
if overflow or overlaps:
    sys.exit("build.sh: layout audit failed")
PY

# Stage 3 -- downscale to the final entry image.
python3 "$root/render/finalize.py"
