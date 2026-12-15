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
 * Cobbled paths between the plot cells of a 3-column grid: a vertical strip in each gap between
 * columns and a horizontal one in each gap between rows, spanning the grid. The outer rim stays dirt.
 */
export function cobblePaths(cells: readonly Rect[], cols = 3): Rect[] {
  if (cells.length === 0) return []
  const x0 = Math.min(...cells.map((c) => c.x))
  const y0 = Math.min(...cells.map((c) => c.y))
  const x1 = Math.max(...cells.map((c) => c.x + c.w))
  const y1 = Math.max(...cells.map((c) => c.y + c.h))
  const out: Rect[] = []
  for (let c = 0; c + 1 < Math.min(cols, cells.length); c++) {
    const a = cells[c]
    const b = cells[c + 1]
    out.push({ x: a.x + a.w, y: y0, w: b.x - a.x - a.w, h: y1 - y0 })
  }
  for (let r = cols; r < cells.length; r += cols) {
    const a = cells[r - cols]
    const b = cells[r]
    out.push({ x: x0, y: a.y + a.h, w: x1 - x0, h: b.y - a.y - a.h })
  }
  return out.filter((p) => p.w > 0 && p.h > 0)
}
