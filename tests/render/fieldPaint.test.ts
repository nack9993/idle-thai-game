import { describe, expect, it } from 'vitest'
import { FIELD_KIT } from '../../src/art/fieldKit'
import type { Sprite } from '../../src/art/pixels'
import { bedBox, cobblePaths, fitSprite, yardRects } from '../../src/render/fieldPaint'

/** A w×h sprite whose pixel (x, y) is the character for x on row y's own alphabet offset. */
function grid(w: number, h: number): Sprite {
  const keys = 'abcdefghijklmnopqrstuvwxyz'
  return { w, h, rows: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => keys[(x + y) % keys.length]).join('')) }
}

describe('fitSprite', () => {
  it('returns the sprite itself when the box is as big or bigger', () => {
    const s = grid(10, 8)
    expect(fitSprite(s, 10, 8)).toBe(s)
    expect(fitSprite(s, 20, 20)).toBe(s)
  })

  it('shrinks to the box and keeps the border rows and columns whole', () => {
    const s = grid(20, 16)
    const f = fitSprite(s, 14, 11, 3)
    expect(f.w).toBe(14)
    expect(f.h).toBe(11)
    expect(f.rows).toHaveLength(11)
    for (const row of f.rows) expect(row).toHaveLength(14)
    // Corners copied from the source corners.
    expect(f.rows[0].slice(0, 3)).toBe(s.rows[0].slice(0, 3))
    expect(f.rows[10].slice(-3)).toBe(s.rows[15].slice(-3))
  })

  it('fits the kit bed into the smallest plot cells', () => {
    const f = fitSprite(FIELD_KIT.bed, 28, 23)
    expect([f.w, f.h]).toEqual([28, 23])
  })
})

describe('bedBox', () => {
  it('centres a smaller bed and clamps a larger one to the cell', () => {
    expect(bedBox({ x: 10, y: 20, w: 36, h: 33 }, { w: 32, h: 33 })).toEqual({ x: 12, y: 20, w: 32, h: 33 })
    expect(bedBox({ x: 0, y: 0, w: 28, h: 23 }, { w: 32, h: 33 })).toEqual({ x: 0, y: 0, w: 28, h: 23 })
  })
})

describe('cobblePaths', () => {
  it('runs one strip through each gap between columns and between rows', () => {
    // 3×2 grid of 10×10 cells, 4 px apart.
    const cells = [0, 1].flatMap((r) => [0, 1, 2].map((c) => ({ x: c * 14, y: r * 14, w: 10, h: 10 })))
    expect(cobblePaths(cells)).toEqual([
      { x: 10, y: 0, w: 4, h: 24 },
      { x: 24, y: 0, w: 4, h: 24 },
      { x: 0, y: 10, w: 38, h: 4 },
    ])
  })

  const nine = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ x: c * 14, y: r * 14, w: 10, h: 10 })))

  it.each([
    [3, [[10, 0, 4, 10], [24, 0, 4, 10]]],
    [4, [[10, 0, 4, 10], [24, 0, 4, 10], [0, 10, 10, 4]]],
    [5, [[10, 0, 4, 24], [24, 0, 4, 10], [0, 10, 24, 4]]],
    [9, [[10, 0, 4, 38], [24, 0, 4, 38], [0, 10, 38, 4], [0, 24, 38, 4]]],
  ])('lays stones only between the %i plots shown', (shown, want) => {
    expect(cobblePaths(nine, shown)).toEqual(want.map(([x, y, w, h]) => ({ x, y, w, h })))
  })

  it('gives nothing for cells that touch', () => {
    expect(cobblePaths([0, 1, 2].map((c) => ({ x: c * 10, y: 0, w: 10, h: 10 })))).toEqual([])
  })
})

describe('yardRects', () => {
  it('puts dirt under the shown plots only, joined across the gaps', () => {
    const cells = [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => ({ x: 4 + c * 14, y: 4 + r * 14, w: 10, h: 10 })))
    for (const shown of [4, 5, 9]) expect(yardRects(cells, shown, 4)).toHaveLength(shown)
    const [a, b] = yardRects(cells, 4, 4)
    expect(a).toEqual({ x: 0, y: 0, w: 18, h: 18 })
    expect(b.x).toBeLessThanOrEqual(a.x + a.w)
  })
})
