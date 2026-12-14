import { describe, expect, it } from 'vitest'
import { nextRandom } from '../../src/core/rng'

describe('nextRandom', () => {
  it('is pure for the same seed', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42))
  })

  it('stays in [0,1) with a sane mean over 1000 draws', () => {
    let seed = 1
    let sum = 0
    for (let i = 0; i < 1000; i++) {
      const [v, s] = nextRandom(seed)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
      sum += v
      seed = s
    }
    const mean = sum / 1000
    expect(mean).toBeGreaterThan(0.45)
    expect(mean).toBeLessThan(0.55)
  })
})
