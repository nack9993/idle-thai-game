#!/usr/bin/env bash
# One-shot NB3 sprite-sheet customers: one generation per character, then one command.
#
#   tools/nb3/sheet.sh new    <char_id>                  # workspace + inputs + character.txt to fill in
#   tools/nb3/sheet.sh prompt <char_id>                  # build the prompt from character.txt, copy it
#   tools/nb3/sheet.sh build  <char_id> <nb3_image> <camelId>
#                                                        # split, extract, assemble, clean, import
#
# char_id is snake_case (the workspace folder), camelId the game id (src/art/sheets/<camelId>.ts).
# Generate in Nano Banana 3 with Image 1 = inputs/image1_starter.png, Image 2 = inputs/image2_walk_all_2x2.png
# (walk S, E, N plus standing poses bottom-right),
# 4:3, 4K (2K works too). After build, register camelId in src/art/sheetCustomers.ts and
# ARCHETYPE_SHEETS in src/render/customerLook.ts.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/tools/nb3"
SKILL="$HOME/.claude/skills/nb3-pixel-character-craft"
VENV="$HOME/.cache/nb3venv"
ARCH=cozy_48

py() {
  if [ ! -x "$VENV/bin/python" ]; then
    python3 -m venv "$VENV" && "$VENV/bin/pip" install -q pillow numpy
  fi
  "$VENV/bin/python" -I "$@"
}

cmd="${1:-}"; id="${2:-}"
[ -n "$cmd" ] && [ -n "$id" ] || { sed -n '2,12p' "$0"; exit 1; }
D="$ROOT/pixel_chars/$id"

case "$cmd" in
new)
  mkdir -p "$D"/{inputs,raw,strips,out}
  cp "$SKILL/starters/$ARCH/jp_urban_nb3_card.png" "$D/inputs/image1_starter.png"
  py - "$SKILL/mannequins/$ARCH/topdown4/cards" "$D/inputs/image2_walk_all_2x2.png" <<'EOF'
import sys
from PIL import Image, ImageOps
cards, out = sys.argv[1], sys.argv[2]
c = {d: Image.open(f"{cards}/ref2_walk_{d}_2x4.png").convert("RGB") for d in "SEN"}
w, h = c["S"].size
im = Image.new("RGB", (w * 2, h * 2), (255, 0, 255))
im.paste(c["S"], (0, 0)); im.paste(c["E"], (w, 0)); im.paste(c["N"], (0, h))
# Bottom-right: standing mannequins (first frame of each idle card), top row S S E E, bottom N N W W,
# so NB3 draws the standing poses at the same size as the walk.
sw, sh = w // 4, h // 2
stand = {d: Image.open(f"{cards}/ref2_idle_{d}_2x4.png").convert("RGB").crop((0, 0, sw, sh)) for d in "SEN"}
stand["W"] = ImageOps.mirror(stand["E"])
for i, d in enumerate("SSEENNWW"):
    im.paste(stand[d], (w + (i % 4) * sw, h + (i // 4) * sh))
im.save(out)
EOF
  [ -f "$D/character.txt" ] || cat > "$D/character.txt" <<'EOF'
- Who: ...
- Hair: ...
- Outfit: ...
- Skin: warm light-tan Southeast Asian skin tone.
## side
(what to watch in the side view, e.g. where a bag hangs)
## back
(what shows from behind, e.g. backpack centred on the back)
EOF
  echo "workspace: $D"
  echo "next: fill in $D/character.txt, then: tools/nb3/sheet.sh prompt $id"
  ;;

prompt)
  py - "$HERE/prompt_template.txt" "$D/character.txt" > "$D/prompt.txt" <<'EOF'
import sys
tpl, char = open(sys.argv[1]).read(), open(sys.argv[2]).read()
parts = {"main": [], "side": [], "back": []}
cur = "main"
for line in char.splitlines():
    if line.strip().lower() in ("## side", "## back"):
        cur = line.strip()[3:].lower(); continue
    parts[cur].append(line)
fill = lambda k: " ".join(l.strip() for l in parts[k] if l.strip())
print(tpl.replace("{{CHARACTER}}", "\n".join(parts["main"]).strip("\n"))
         .replace("{{SIDE_NOTE}}", fill("side")).replace("{{BACK_NOTE}}", fill("back")), end="")
EOF
  pbcopy < "$D/prompt.txt"
  echo "prompt copied to clipboard (also saved as $D/prompt.txt)"
  echo "Image 1: $D/inputs/image1_starter.png"
  echo "Image 2: $D/inputs/image2_walk_all_2x2.png"
  echo "4:3, 4K"
  ;;

build)
  src="${3:?nb3 image path}"; camel="${4:?camelCase game id}"
  ext="${src##*.}"; dest="$D/raw/${id}_all.$ext"
  [ "$(cd "$(dirname "$src")" && pwd)/$(basename "$src")" = "$dest" ] || cp "$src" "$dest"
  rm -f "$D/strips/${id}_idle.png"
  py "$HERE/split_2x2.py" "$D/raw/${id}_all.$ext" "$id" >/dev/null
  for d in S E N; do
    py "$SKILL/tools/extract_nb3_strip.py" --input "$D/raw/${id}_${d}_2x4.png" --archetype $ARCH \
      --output "$D/strips/${id}_${d}_2x4.png" >/dev/null
  done
  py "$SKILL/tools/assemble_sheet.py" --perspective topdown4 --archetype $ARCH --input-dir "$D/strips" \
    --prefix "$id" --output "$D/out/${id}_walk.png" --lock-head > "$D/out/qc.json" || true  # exits non-zero on QC alerts
  [ -f "$D/out/${id}_walk.png" ] || { echo "assemble failed, see $D/out/qc.json"; exit 1; }
  if grep -q '"floatingFootAlert": true' "$D/out/qc.json"; then
    echo "warning: QC flagged a floating foot (clean_sheet grounds every frame; check the preview)"
  fi
  if [ -f "$D/raw/${id}_idle_2x4.png" ]; then
    py "$SKILL/tools/extract_nb3_strip.py" --input "$D/raw/${id}_idle_2x4.png" --archetype $ARCH \
      --output "$D/strips/${id}_idle.png" >/dev/null
    py "$HERE/add_idle_row.py" "$D/out/${id}_walk.png" "$D/strips/${id}_idle.png"
  fi
  py "$HERE/clean_sheet.py" "$D/out/${id}_walk.png"
  # Merge JPEG noise as little as possible: the smallest colour distance that fits the palette.
  for m in 20 22 24 26 28 30; do
    if (cd "$ROOT" && npx tsx tools/importSheet.ts "pixel_chars/$id/out/${id}_walk.png" "$camel" $m 2>/dev/null); then
      ok=1; break
    fi
  done
  [ "${ok:-}" ] || { echo "import failed even at mergeDist 30"; exit 1; }
  py - "$D/out/${id}_walk.png" "$D/out/${id}_preview_6x.png" <<'EOF'
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
bg = Image.new("RGBA", im.size, (66, 56, 80, 255)); bg.alpha_composite(im)
bg.resize((im.width * 6, im.height * 6), Image.NEAREST).save(sys.argv[2])
EOF
  echo "preview: $D/out/${id}_preview_6x.png"
  echo "next: add '$camel' to src/art/sheetCustomers.ts and ARCHETYPE_SHEETS in src/render/customerLook.ts"
  ;;

*) sed -n '2,12p' "$0"; exit 1 ;;
esac
