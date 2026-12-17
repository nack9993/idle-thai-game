"""Cuts an NB3 fidget image into a strip of game-size frames, and makes a preview.

  ~/.cache/nb3venv/bin/python tools/nb3/extract_fidget.py <result.png|jpeg> <out_dir>

The image is 4 frames in one 16:9 row on magenta, made from an input card with the character's feet on
row 58 of a 128x72 pixel grid. Frames keep that ground line, so a hop stays in the air. Writes
strip.png (for tools/importFidget.ts) and frames.png (enlarged, to look at).
"""
import sys
import numpy as np
from PIL import Image

W, H, SLOT, CELL = 128, 72, 32, 48
CARD_FOOT, FOOT = 58, 43

src, out = sys.argv[1:3]
im = np.array(Image.open(src).convert("RGB")).astype(float)
h, w = im.shape[:2]
if abs(w / h - W / H) > 0.02:
    sys.exit(f"expected a 16:9 image, got {w}x{h}")
grid = np.zeros((H, W, 4), np.uint8)
for y in range(H):
    for x in range(W):
        # The middle of each block only: its edges carry JPEG blur.
        block = im[int((y + .3) * h / H):int((y + .7) * h / H) + 1, int((x + .3) * w / W):int((x + .7) * w / W) + 1]
        r, g, b = np.median(block.reshape(-1, 3), 0)
        if not (r > 170 and b > 170 and g < 100):
            grid[y, x] = (r, g, b, 255)

frames = []
for i in range(W // SLOT):
    slot = grid[:, i * SLOT:(i + 1) * SLOT]
    cell = np.zeros((CELL, CELL, 4), np.uint8)
    cell[:, 8:8 + SLOT] = slot[CARD_FOOT - FOOT:CARD_FOOT - FOOT + CELL]
    ys, xs = np.where(slot[..., 3])
    lost = int((slot[..., 3] > 0).sum() - (cell[..., 3] > 0).sum())
    print(f"frame {i + 1}: lowest row {ys.max() - CARD_FOOT + FOOT} (ground {FOOT}), x {xs.min()}-{xs.max()}" + (f", {lost} PIXELS CUT OFF" if lost else ""))
    frames.append(cell)
strip = Image.fromarray(np.hstack(frames))
strip.save(f"{out}/strip.png")
bg = Image.new("RGBA", strip.size, (243, 234, 216, 255))
bg.alpha_composite(strip)
bg.resize((strip.width * 8, strip.height * 8), Image.NEAREST).save(f"{out}/frames.png")
