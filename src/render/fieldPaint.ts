/**
 * Helpers that lay the field kit (src/art/fieldKit.ts) out on the farm: garden beds fitted to
 * plot cells of any size and the cobbled area between the beds. Pure, so they can be tested.
 */
import type { Sprite } from '../art/pixels'
import type { Rect } from './layout'

/**
 * `s` shrunk to at most `w`×`h` by dropping rows and columns from its middle; the `border` rows and
 * columns on each side (outline, grass tufts) are kept whole. Never grows: a box larger than the
 * sprite gives the sprite unchanged.
 */
export function fitSprite(s: Sprite, w: number, h: number, border = 5): Sprite {
  const tw = Math.min(s.w, Math.max(1, w))
  const th = Math.min(s.h, Math.max(1, h))
  if (tw === s.w && th === s.h) return s
  const xs = axis(s.w, tw, border)
  const ys = axis(s.h, th, border)
  return { ...s, w: tw, h: th, rows: ys.map((y) => xs.map((x) => s.rows[y][x]).join('')) }
}

/** Source index for each of `to` target indices: both ends copied, the middle sampled evenly. */
function axis(from: number, to: number, border: number): number[] {
  const b = Math.min(border, Math.floor(to / 2))
  const midFrom = from - 2 * b
  const midTo = to - 2 * b
  return Array.from({ length: to }, (_, t) => {
    if (t < b) return t
    if (t >= to - b) return from - (to - t)
    return b + Math.floor(((t - b + 0.5) * midFrom) / midTo)
  })
}

/** Where a bed of `bed`'s size sits in plot cell `cell`: fitted, centred, in whole pixels. */
export function bedBox(cell: Rect, bed: { w: number; h: number }): Rect {
  const w = Math.min(bed.w, cell.w)
  const h = Math.min(bed.h, cell.h)
  return { x: cell.x + Math.floor((cell.w - w) / 2), y: cell.y + Math.floor((cell.h - h) / 2), w, h }
}

/**
 * Cobbled paths between the first `shown` plot cells of a 3-column grid: a vertical strip in each gap
 * between columns and a horizontal one in each gap between rows, only as long as there are plots on
 * both sides. The outer rim stays dirt.
 */
export function cobblePaths(cells: readonly Rect[], shown = cells.length, cols = 3): Rect[] {
  const out: Rect[] = []
  const n = Math.min(shown, cells.length)
  for (let c = 0; c + 1 < Math.min(cols, n); c++) {
    const a = cells[c]
    const b = cells[c + 1]
    // The lowest row that has a plot right of this gap.
    const last = cells[c + cols * Math.floor((n - 2 - c) / cols)]
    out.push({ x: a.x + a.w, y: a.y, w: b.x - a.x - a.w, h: last.y + last.h - a.y })
  }
  for (let r = cols; r < n; r += cols) {
    const a = cells[r - cols]
    const last = cells[Math.min(r + cols, n) - 1]
    out.push({ x: a.x, y: a.y + a.h, w: last.x + last.w - a.x, h: cells[r].y - a.y - a.h })
  }
  return out.filter((p) => p.w > 0 && p.h > 0)
}

/** The dirt yard under the first `shown` plots: each cell grown by `pad`, so neighbours join up. */
export function yardRects(cells: readonly Rect[], shown: number, pad: number): Rect[] {
  return cells.slice(0, shown).map((c) => ({ x: c.x - pad, y: c.y - pad, w: c.w + 2 * pad, h: c.h + 2 * pad }))
}
