import { describe, expect, it } from 'vitest'
import { GRASS_TILES } from '../../src/art/grassTiles'
import { PEN_DECOR } from '../../src/art/penDecor'
import { PEN_KIT } from '../../src/art/penKit'
import { penKitRuns, penLookOf, penLookOfKit } from '../../src/render/penKitPaint'

const kit = penLookOfKit(PEN_KIT.crab!)

describe('penKitRuns', () => {
  it.each([
    [75, 48],
    [49, 48],
    [91, 33],
    [248, 38],
    [20, 14],
  ])('covers a %i×%i pen exactly, nothing outside it', (w, h) => {
    const covered = Array.from({ length: h }, () => Array<boolean>(w).fill(false))
    for (const r of penKitRuns(kit, w, h, 3)) {
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeLessThan(h)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x + r.len).toBeLessThanOrEqual(w)
      for (let i = 0; i < r.len; i++) covered[r.y][r.x + i] = true
    }
    // The floor tiles leave no hole.
    expect(covered.every((row) => row.every(Boolean))).toBe(true)
  })

  it('is the same for the same seed', () => {
    expect(penKitRuns(kit, 75, 48, 9)).toEqual(penKitRuns(kit, 75, 48, 9))
  })

  it.each(Object.keys(PEN_DECOR) as (keyof typeof PEN_DECOR)[])('covers a phone pen with the %s decor', (a) => {
    const look = penLookOf(PEN_KIT.crab!, PEN_DECOR[a], GRASS_TILES[0])
    const covered = Array.from({ length: 48 }, () => Array<boolean>(49).fill(false))
    for (const r of penKitRuns(look, 49, 48, 5)) for (let i = 0; i < r.len; i++) covered[r.y][r.x + i] = true
    expect(covered.every((row) => row.every(Boolean))).toBe(true)
  })
})
