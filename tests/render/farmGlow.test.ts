import { describe, expect, it } from 'vitest'
import { PRICE_SIGN } from '../../src/art/farm'
import { spriteRuns } from '../../src/art/pixels'
import { GLOW_CYCLE_SEC, GLOW_MIN, HALO_ALPHA, haloCells, readyGlow } from '../../src/render/farmGlow'

describe('readyGlow', () => {
  it('swells from faint to full and back each cycle', () => {
    expect(readyGlow(0)).toBeCloseTo(GLOW_MIN)
    expect(readyGlow(GLOW_CYCLE_SEC / 2)).toBeCloseTo(1)
    expect(readyGlow(GLOW_CYCLE_SEC)).toBeCloseTo(GLOW_MIN)
  })

  it('never goes out nor past full', () => {
    for (let t = 0; t < 10; t += 1 / 60) {
      expect(readyGlow(t)).toBeGreaterThanOrEqual(GLOW_MIN - 1e-9)
      expect(readyGlow(t)).toBeLessThanOrEqual(1 + 1e-9)
    }
  })
})

describe('haloCells', () => {
  const cells = haloCells(PRICE_SIGN)
  const art = new Set(spriteRuns(PRICE_SIGN).flatMap((r) => Array.from({ length: r.len }, (_, i) => `${r.x + i},${r.y}`)))

  it('surrounds the art without covering it, each pixel once', () => {
    const keys = cells.map(({ x, y }) => `${x},${y}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.some((k) => art.has(k))).toBe(false)
  })

  it('touches the art with its first ring and has every ring', () => {
    for (const { x, y } of cells.filter((c) => c.ring === 0)) {
      expect([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([a, b]) => art.has(`${a},${b}`))).toBe(true)
    }
    expect(new Set(cells.map((c) => c.ring)).size).toBe(HALO_ALPHA.length)
  })
})
