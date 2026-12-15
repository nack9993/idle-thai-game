"""Split a one-shot NB3 sheet made from image2_walk_all_2x2.png into the three 2x4 walk sheets.

Layout of the card (and so of the NB3 output): top-left S, top-right E, bottom-left N walk cycles;
bottom-right standing poses (top row S, S, E, E; bottom row N, N, W, W), or empty. Each quarter is a
normal 4:3 2x4 sheet that extract_nb3_strip.py reads. The standing quarter is written only if drawn.

    python3 tools/nb3/split_2x2.py pixel_chars/uni_boy/raw/uni_boy_all.png uni_boy
    -> pixel_chars/uni_boy/raw/uni_boy_{S,E,N}_2x4.png (+ uni_boy_idle_2x4.png)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src, char = Path(sys.argv[1]), sys.argv[2]
im = Image.open(src).convert("RGB")
w, h = im.width // 2, im.height // 2
for d, (x, y) in {"S": (0, 0), "E": (w, 0), "N": (0, h)}.items():
    out = src.parent / f"{char}_{d}_2x4.png"
    im.crop((x, y, x + w, y + h)).save(out)
    print(out)

# The standing quarter counts as drawn when more than 2% of it is clearly not magenta.
idle = im.crop((w, h, 2 * w, 2 * h))
a = np.asarray(idle).astype(int)
drawn = int((~((a[..., 0] > 180) & (a[..., 2] > 180) & (a[..., 1] < 90))).sum())
out = src.parent / f"{char}_idle_2x4.png"
if drawn > w * h * 0.02:
    idle.save(out)
    print(out)
elif out.exists():
    out.unlink()
