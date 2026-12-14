import type { Sprite } from '../art/pixels'

/** Palette char the rim pixels are written with; the scene swaps it for the rim color. */
export const RIM_CHAR = 'y'
const OUTLINE = 'k'

/**
 * Rim light for a pixel sprite lit from above and, optionally, one side (-1 left, 1 right).
 * Marks the first `depth` non-outline pixels just inside the silhouette on each lit edge,
 * so the outline stays dark and the glow reads as light catching the hair and shoulders.
 * Characters draw at half an art pixel, so the default depth of 2 is one art pixel thick.
 */
export function rimOf(s: Sprite, side: -1 | 0 | 1, depth = 2): Sprite {
  const grid = s.rows.map((r) => [...r].map(() => '.'))
  const mark = (x: number, y: number) => (grid[y][x] = RIM_CHAR)
  const at = (x: number, y: number) => s.rows[y][x]

  for (let x = 0; x < s.w; x++) {
    let y = 0
    while (y < s.h && at(x, y) === '.') y++
    while (y < s.h && at(x, y) === OUTLINE) y++
    for (let d = 0; d < depth && y + d < s.h && at(x, y + d) !== '.' && at(x, y + d) !== OUTLINE; d++) mark(x, y + d)
  }
  if (side !== 0) {
    for (let y = 0; y < s.h; y++) {
      let x = side < 0 ? 0 : s.w - 1
      const step = side < 0 ? 1 : -1
      const inside = (i: number) => i >= 0 && i < s.w
      while (inside(x) && at(x, y) === '.') x += step
      while (inside(x) && at(x, y) === OUTLINE) x += step
      for (let d = 0; d < depth; d++) {
        const xi = x + d * step
        if (!inside(xi) || at(xi, y) === '.' || at(xi, y) === OUTLINE) break
        mark(xi, y)
      }
    }
  }
  return { w: s.w, h: s.h, rows: grid.map((r) => r.join('')) }
}
