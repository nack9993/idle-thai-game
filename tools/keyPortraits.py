"""Cuts full-body portraits on a flat magenta backdrop into the dialogue box's busts.

    ~/.cache/nb3venv/bin/python -I tools/keyPortraits.py chef

(tools/nb3/sheet.sh makes that Python environment.) Reads art-src/storytelling/<char>/<expression>.jpeg
and writes lossless WebP to src/assets/storytelling/characters/<char>/<expression>.webp. Every picture
is cropped to the same square, so the head must sit in the same place in all of them.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
# The bust, as left, top and size in fractions of the picture's width.
CROP = {"chef": (0.234, 0.511, 0.635), "partner": (0.130, 0.141, 0.745)}
SIZE = 432
MAGENTA = np.array([255.0, 0.0, 255.0])


def key(im: Image.Image) -> Image.Image:
    """Makes the magenta transparent and takes its tint out of the outline."""
    a = np.asarray(im.convert("RGB")).astype(float)
    pink = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    solid = Image.fromarray(((pink < 125) * 255).astype("uint8"))
    edge = np.asarray(solid.filter(ImageFilter.MinFilter(15))) == 0
    share = (np.clip((pink - 12) / 243, 0, 0.9) * edge)[..., None]
    a = (a - share * MAGENTA) / (1 - share)
    return Image.fromarray(np.dstack([a.clip(0, 255), np.asarray(solid)]).astype("uint8"), "RGBA")


def main(char: str) -> None:
    left, top, size = CROP[char]
    dest = ROOT / "src/assets/storytelling/characters" / char
    for src in sorted((ROOT / "art-src/storytelling" / char).glob("*.jpeg")):
        im = key(Image.open(src))
        box = [round(v * im.width) for v in (left, top, left + size, top + size)]
        # Resized with premultiplied alpha, so the clear pixels don't tint the edge.
        bust = im.crop(box).convert("RGBa").resize((SIZE, SIZE), Image.LANCZOS).convert("RGBA")
        out = dest / f"{src.stem}.webp"
        bust.save(out, lossless=True, method=6)
        print(f"{out.relative_to(ROOT)}  {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main(sys.argv[1])
