"""Cuts the customers' full-body cutscene art off its magenta backdrop.

    ~/.cache/nb3venv/bin/python tools/cutCustomers.py

Reads art-src/storytelling/customers/<customer>/: neutral.jpeg (one figure), moods.jpeg (four figures
in a row under their labels: smile, laugh, excited, surprised), or both. Writes to
art-export/cutscene-customers/<customer>/:
  full/<expression>.webp  the whole figure
  face/<expression>.webp  the bust, 432x432 like Sek's, for the dialogue box
momKid's child gets busts of their own in momKid-child/face/.
Nothing there is bundled. Copy what a scene uses into src/assets: every file under
src/assets/storytelling/characters ships with the game and is loaded before the story starts.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from keyPortraits import ROOT, SIZE, key

SRC = ROOT / "art-src/storytelling/customers"
DEST = ROOT / "art-export/cutscene-customers"
MOODS = ("smile", "laugh", "excited", "surprised")
# The full figures are saved at half the size of the single pictures.
SCALE = 0.5
# The size of a single picture's figure and bust, for customers who only have a moods sheet.
HEIGHT = 2061
SIDE = 704
# The child beside momKid: head centre x, hair top y and the edge of the mother's skirt, as fractions
# of the figure.
CHILD = {
    "neutral": (0.78, 0.545, 0.58),
    "smile": (0.78, 0.547, 0.585),
    "laugh": (0.795, 0.545, 0.566),
    "excited": (0.697, 0.537, 0.504),
    "surprised": (0.80, 0.547, 0.573),
}
# How far below the top of the picture the bust's head starts, as a fraction of the bust.
HEADROOM = 0.04


def runs(filled: np.ndarray, gap: int) -> list[tuple[int, int]]:
    """The stretches of True, joined where they are less than `gap` apart."""
    at = np.flatnonzero(filled)
    cuts = np.flatnonzero(np.diff(at) > gap)
    starts = [at[0], *at[cuts + 1]]
    return [(int(a), int(b) + 1) for a, b in zip(starts, [*at[cuts], at[-1]])]


def trim(im: Image.Image) -> Image.Image:
    return im.crop(im.getchannel("A").getbbox())


def resize(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    # Premultiplied alpha, so the clear pixels don't tint the edge.
    return im.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def split(im: Image.Image) -> list[Image.Image]:
    """The figures of a moods sheet, without the labels above them."""
    solid = np.asarray(im.getchannel("A")) > 0
    top, bottom = max(runs(solid.sum(1) > 2, 8), key=lambda r: r[1] - r[0])
    cols = [c for c in runs(solid[top:bottom].sum(0) > 2, 8) if c[1] - c[0] > 100]
    if len(cols) != len(MOODS):
        raise SystemExit(f"expected {len(MOODS)} figures, found {len(cols)}")
    return [trim(im.crop((a, top, b, bottom))) for a, b in cols]


def bust(fig: Image.Image, side: int, at: tuple[float, float] | None = None) -> Image.Image:
    """A square around the head; `at` is its centre x and top, else the hair finds it."""
    if at is None:
        hair = np.asarray(fig.getchannel("A"))[: side // 4] > 0
        x, top = float(np.flatnonzero(hair.any(0))[[0, -1]].mean()), 0.0
    else:
        x, top = at
    left, up = round(x - side / 2), round(top - side * HEADROOM)
    return resize(fig.crop((left, up, left + side, up + side)), (SIZE, SIZE))


def child(fig: Image.Image, side: int, name: str) -> Image.Image:
    """The child's bust, with the mother's blue skirt cleared from beside and behind their arm."""
    x, top, skirt = CHILD[name]
    a = np.array(fig)
    left = a[:, : round(fig.width * skirt)]
    left[left[..., 2].astype(int) > left[..., 0].astype(int) + 8] = 0
    return bust(Image.fromarray(a), round(side * 0.75), (fig.width * x, fig.height * top))


def save(im: Image.Image, char: str, kind: str, name: str) -> None:
    out = DEST / char / kind / f"{name}.webp"
    out.parent.mkdir(parents=True, exist_ok=True)
    im.save(out, lossless=True, method=6)
    print(f"{out.relative_to(ROOT)}  {im.width}x{im.height}  {out.stat().st_size // 1024} KB")


def main() -> None:
    for folder in sorted(p for p in SRC.iterdir() if p.is_dir()):
        char = folder.name
        figures, height = {}, HEIGHT
        if (folder / "neutral.jpeg").exists():
            fig = trim(key(Image.open(folder / "neutral.jpeg")))
            figures["neutral"], height = (fig, 1.0), fig.height
        if (folder / "moods.jpeg").exists():
            moods = split(key(Image.open(folder / "moods.jpeg")))
            # The smile is the single picture's pose, so it gives the sheet's scale.
            k = height / moods[0].height
            figures |= {name: (m, k) for name, m in zip(MOODS, moods)}
        for name, (f, k) in figures.items():
            save(resize(f, (round(f.width * k * SCALE), round(f.height * k * SCALE))), char, "full", name)
            save(bust(f, round(SIDE / k)), char, "face", name)
            if char == "momKid":
                save(child(f, round(SIDE / k), name), "momKid-child", "face", name)


main()
