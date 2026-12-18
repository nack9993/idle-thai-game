"""Turn an NB3 vendor sheet (7 anims x 4 frames on #FF00FF) into src/art/sheets/<camelId>.ts.

    ~/.cache/nb3venv/bin/python -I tools/nb3/vendor_sheet.py <nb3.jpg> <camelId> [preview.png]

The sheet is a virtual pixel grid drawn at ~11px per block. The block size and phase are found from
the edge profile, each block is sampled at its centre, and the result is split into 7 columns
(idle walk cook serve cheer wave blink) x 4 rows. Each frame is bottom-aligned in a 28x28 cell (the
counter hides the last 2 rows) and keeps its sideways offset within the column, so the walk sway
survives. Colours are merged like tools/importSheet.ts; the darkest common one becomes ink `k`.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ANIMS = ["idle", "walk", "cook", "serve", "cheer", "wave", "blink"]
ROWS = 4
W = int(__import__("os").environ.get("VENDOR_W", "28"))
H = 28
COUNTER_ROW = 26
MERGE = int(sys.argv[4]) if len(sys.argv) > 4 else 30
KEYS = "ABCDEFGHIJLMNOPQRSTUVWXYZabcdefghijlmnopqrstuvwxz0123456789"

src, cid = sys.argv[1], sys.argv[2]
preview = sys.argv[3] if len(sys.argv) > 3 else None
im = np.asarray(Image.open(src).convert("RGB")).astype(np.int32)
ih, iw, _ = im.shape
bg = (im[..., 0] > 170) & (im[..., 1] < 110) & (im[..., 2] > 170)


def grid(axis, size=None):
    """Best (block size, phase) along an axis from the summed edge strength; size fixes the block."""
    d = np.abs(np.diff(im, axis=axis)).sum(axis=2).sum(axis=1 - axis).astype(np.float64)
    best = (0, 0, 0)
    for s in [size] if size else np.arange(10.0, 13.0, 0.01):
        n = int(len(d) / s)
        for p in np.arange(0, s, 0.25):
            idx = np.round(p + s * np.arange(n)).astype(int)
            idx = idx[idx < len(d)]
            sc = d[idx].mean()
            if sc > best[0]:
                best = (sc, s, p)
    return best[1], best[2]


sx, px = grid(1)
# Blocks are square; the vertical edge profile alone can lock onto a wrong size.
sy, py = grid(0, sx)
print(f"block {sx:.2f}x{sy:.2f}, phase {px:.2f},{py:.2f}")

# Sample every block: the median colour of its inner half, empty when mostly magenta.
nx, ny = int((iw - px) / sx), int((ih - py) / sy)
low = np.zeros((ny, nx, 3), np.int32)
solid = np.zeros((ny, nx), bool)
for j in range(ny):
    for i in range(nx):
        x0, x1 = int(px + sx * (i + 0.3)), int(px + sx * (i + 0.7)) + 1
        y0, y1 = int(py + sy * (j + 0.3)), int(py + sy * (j + 0.7)) + 1
        m = bg[y0:y1, x0:x1]
        if m.mean() > 0.5:
            continue
        c = np.median(im[y0:y1, x0:x1][~m], axis=0)
        # Magenta fringe from the background: it sits on the outline, so it becomes outline.
        if c[0] > 110 and c[2] > 100 and c[1] < 0.6 * min(c[0], c[2]):
            c = np.array([50, 28, 40])
        low[j, i] = c
        solid[j, i] = True
print(f"grid {nx}x{ny}")

# Colour merge, most common first.
cols, counts = np.unique(low[solid], axis=0, return_counts=True)
order = np.argsort(-counts)
entries, lookup = [], {}
for k in order:
    c = cols[k]
    best = -1
    for e, (ec, _) in enumerate(entries):
        dd = np.hypot.reduce(ec - c) if False else float(np.sqrt(((ec - c) ** 2).sum()))
        if dd <= MERGE and (best < 0 or dd < float(np.sqrt(((entries[best][0] - c) ** 2).sum()))):
            best = e
    if best < 0:
        best = len(entries)
        entries.append([c.copy(), 0])
    entries[best][1] += int(counts[k])
    lookup[tuple(c)] = best
total = sum(n for _, n in entries)
luma = lambda c: 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
ink = min((e for e in range(len(entries)) if entries[e][1] >= total * 0.02), key=lambda e: luma(entries[e][0]))
others = [e for e in range(len(entries)) if e != ink]
if len(others) > len(KEYS):
    sys.exit(f"{len(entries)} colours, raise MERGE")
key = {ink: "k", **{e: KEYS[n] for n, e in enumerate(others)}}
print(f"{len(entries)} colours")

# Split into cells by the empty gaps between frames.
def runs(mask):
    out, start = [], None
    for i, v in enumerate(list(mask) + [False]):
        if v and start is None:
            start = i
        if not v and start is not None:
            out.append((start, i))
            start = None
    return out

colruns = [r for r in runs(solid.any(axis=0)) if r[1] - r[0] > 8]
rowruns = [r for r in runs(solid.any(axis=1)) if r[1] - r[0] > 8]
assert len(colruns) == len(ANIMS) and len(rowruns) == ROWS, (colruns, rowruns)

frames, overflow = {}, []
for a, (c0, c1) in enumerate(colruns):
    # The column's centre, so each frame keeps its sway relative to the others in the column.
    mid = (c0 + c1) / 2
    cell_w = (nx - 0) / len(ANIMS)
    frames[ANIMS[a]] = []
    for r, (r0, r1) in enumerate(rowruns):
        sub = solid[r0:r1, :]
        ys, xs = np.nonzero(sub[:, c0:c1])
        bottom = r0 + ys.max()
        left = int(round(mid - W / 2))
        # Too wide for the cell: pull the frame in just enough (the walk sway shrinks a little).
        x_lo, x_hi = c0 + xs.min(), c0 + xs.max()
        if x_hi >= left + W:
            left = x_hi - W + 1
        if x_lo < left:
            left = x_lo
        rows = []
        for y in range(H):
            sy_ = bottom - (H - 1) + y
            row = ""
            for x in range(W):
                sx_ = left + x
                if 0 <= sy_ < ny and c0 <= sx_ < c1 and r0 <= sy_ < r1 and solid[sy_, sx_]:
                    row += key[lookup[tuple(low[sy_, sx_])]]
                else:
                    row += "."
            rows.append(row)
        lost = int(solid[r0:r1, c0:c1].sum()) - sum(ch != "." for ch in "".join(rows))
        if lost:
            overflow.append(f"{ANIMS[a]}[{r}] {lost}px")
        frames[ANIMS[a]].append(rows)
if overflow:
    print("cut off:", ", ".join(overflow))

hexc = lambda c: "0x" + "".join(f"{int(v):02x}" for v in c)
out = [
    f'/** NB3 vendor sheet from {src} (7 anims x 4 frames), via tools/nb3/vendor_sheet.py. */',
    "import type { Palette } from '../pixels'",
    "import type { VendorSheet } from './rim'",
    "",
    "const palette: Palette = {",
    *[f"  {key[e]}: {hexc(entries[e][0])}," for e in [ink] + others],
    "}",
    "",
    f"export const {cid}: VendorSheet = {{",
    f"  w: {W},",
    f"  h: {H},",
    f"  counterRow: {COUNTER_ROW},",
    f"  dx: {(W - 24) // 2},",
    "  dy: 2,",
    "  palette,",
    "  frames: {",
]
for a in ANIMS:
    out.append(f"    {a}: [")
    for f in frames[a]:
        out += ["      ["] + [f"        '{r}'," for r in f] + ["      ],"]
    out.append("    ],")
out += ["  },", "}", ""]
dest = Path(__file__).resolve().parents[2] / "src/art/sheets" / f"{cid}.ts"
dest.write_text("\n".join(out))
print("wrote", dest)

if preview:
    pal = {key[e]: tuple(int(v) for v in entries[e][0]) for e in key}
    S, G = 8, 2
    sheet = Image.new("RGB", (len(ANIMS) * (W * S + G), ROWS * (H * S + G)), (60, 60, 70))
    for a, name in enumerate(ANIMS):
        for r, f in enumerate(frames[name]):
            for y, row in enumerate(f):
                for x, ch in enumerate(row):
                    col = pal.get(ch, (235, 225, 210) if y < COUNTER_ROW else (150, 110, 80))
                    for yy in range(S):
                        for xx in range(S):
                            sheet.putpixel((a * (W * S + G) + x * S + xx, r * (H * S + G) + y * S + yy), col)
    sheet.save(preview)
    print("preview", preview)
