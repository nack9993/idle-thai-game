"""Clean an assembled NB3 walk sheet in place so tools/importSheet.ts accepts it.

1. Magenta fringe: purple pixels left over from the #FF00FF background become the outline colour
   (removing them would leave holes in the outline).
2. Grounding: each frame moves down so its lowest pixel sits on the sheet's foot row. A walking
   character always has one foot on the ground; NB3 frames sometimes float 3-4px.

    python3 tools/nb3/clean_sheet.py pixel_chars/<char>/out/<char>_walk.png
"""
import sys
from collections import Counter

from PIL import Image

FRAMES = 8

path = sys.argv[1]
im = Image.open(path).convert("RGBA")
px = im.load()
cell = im.width // FRAMES
rows = im.height // cell  # 4 walk rows, plus an optional row of standing poses


def luma(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


opaque = [(x, y) for y in range(im.height) for x in range(im.width) if px[x, y][3] >= 128]
ink = Counter(px[x, y][:3] for x, y in opaque if luma(px[x, y]) < 45).most_common(1)[0][0]
fringe = 0
for x, y in opaque:
    r, g, b, _ = px[x, y]
    # Bright fringe, or the dark near-black magenta left on top of hair (red and blue equal, almost no green).
    if (r > g + 40 and b > g + 40) or (r > g + 25 and b > g + 25 and abs(r - b) < 20 and g <= 24):
        px[x, y] = (*ink, 255)
        fringe += 1


def lowest(c):
    box = c.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox()
    return None if box is None else box[3] - 1


cells = {(c, r): im.crop((c * cell, r * cell, (c + 1) * cell, (r + 1) * cell)) for r in range(rows) for c in range(FRAMES)}
foot = max(lowest(c) for c in cells.values() if lowest(c) is not None)
out = Image.new("RGBA", im.size, (0, 0, 0, 0))
shifts = [0]
for (c, r), img in cells.items():
    if lowest(img) is None:
        continue
    d = foot - lowest(img)
    out.paste(img, (c * cell, r * cell + d))
    shifts.append(d)
out.save(path)
print(f"fringe pixels -> outline: {fringe}; frames lowered by up to {max(shifts)}px onto foot row {foot}")
