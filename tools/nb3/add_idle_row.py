"""Append a row of standing poses to an assembled walk sheet.

Takes the extracted standing strip (8 frames: S, S, E, E, N, N, W, W) and adds a 5th row to the sheet
with one pose per view in the first 4 cells: front = frame 1, right = frame 3, back = frame 5, and
left = frame 3 mirrored, the same way the walk's W row is the E row mirrored. The second frame of each
pair is redrawn by NB3 rather than a breathing step, so it is not used.

    python3 tools/nb3/add_idle_row.py <walk_sheet.png> <idle_strip.png>
"""
import sys

from PIL import Image, ImageOps

sheet_path, strip_path = sys.argv[1], sys.argv[2]
sheet = Image.open(sheet_path).convert("RGBA")
strip = Image.open(strip_path).convert("RGBA")
cell = sheet.width // 8
frame = lambda i: strip.crop((i * cell, 0, (i + 1) * cell, cell))
poses = [frame(0), frame(2), frame(4), ImageOps.mirror(frame(2))]
out = Image.new("RGBA", (sheet.width, cell * 5), (0, 0, 0, 0))
out.paste(sheet.crop((0, 0, sheet.width, cell * 4)), (0, 0))
for i, p in enumerate(poses):
    out.paste(p, (i * cell, cell * 4))
out.save(sheet_path)
print(f"standing poses added as row 5 of {sheet_path}")
