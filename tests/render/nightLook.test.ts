import { describe, expect, it } from 'vitest'
import { easeDarkness, NIGHT_MAX_ALPHA, nightLook } from '../../src/render/nightLook'

describe('nightLook', () => {
  it('is clear by day and tinted at night', () => {
    expect(nightLook(0)).toEqual({ overlayAlpha: 0, glowBoost: 1 })
    expect(nightLook(1)).toEqual({ overlayAlpha: NIGHT_MAX_ALPHA, glowBoost: 3 })
  })

  it('clamps out-of-range darkness', () => {
    expect(nightLook(2).overlayAlpha).toBe(NIGHT_MAX_ALPHA)
    expect(nightLook(-1).overlayAlpha).toBe(0)
  })
})

describe('easeDarkness', () => {
  it('moves toward the target without overshooting', () => {
    const a = easeDarkness(0, 1, 0.1)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(1)
    expect(easeDarkness(0, 1, 10)).toBe(1)
  })
})
