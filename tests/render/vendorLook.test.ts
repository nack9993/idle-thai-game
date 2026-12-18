import { describe, expect, it } from 'vitest'
import { auntieTarget, cookTarget, type VendorState, vendorLook, vendorTarget, WAVE_EVERY, WAVE_SEC } from '../../src/render/vendorLook'

const st = (x: number, o: Partial<{ cooking: boolean; ready: boolean; hasChef: boolean }> = {}) => ({
  x,
  cooking: false,
  ready: false,
  hasChef: false,
  ...o,
})

describe('vendorTarget', () => {
  it('goes to a ready dish before a cooking pot', () => {
    expect(vendorTarget([st(10, { cooking: true }), st(30, { ready: true })])).toBe(30)
  })

  it('ignores stations that have their own chef', () => {
    expect(vendorTarget([st(10, { ready: true, hasChef: true }), st(30, { cooking: true })])).toBe(30)
    expect(vendorTarget([st(10, { cooking: true, hasChef: true })])).toBeNull()
  })
})

const base: VendorState = {
  moving: false,
  serveSec: 0,
  cheerSec: 0,
  excitedSec: 0,
  cooking: false,
  queueEmpty: false,
  clock: WAVE_SEC + 1,
}

describe('vendorLook', () => {
  it('cheer beats serve beats walking beats cooking', () => {
    expect(vendorLook({ ...base, cheerSec: 1, serveSec: 1, moving: true, cooking: true }).anim).toBe('cheer')
    expect(vendorLook({ ...base, serveSec: 1, moving: true, cooking: true }).anim).toBe('serve')
    expect(vendorLook({ ...base, moving: true, cooking: true }).anim).toBe('walk')
    expect(vendorLook({ ...base, cooking: true }).anim).toBe('cook')
    expect(vendorLook(base).anim).toBe('idle')
  })

  it('waves now and then when nobody is queuing', () => {
    expect(vendorLook({ ...base, queueEmpty: true, clock: 0.2 }).anim).toBe('wave')
    expect(vendorLook({ ...base, queueEmpty: true, clock: WAVE_EVERY - 0.1 }).anim).toBe('idle')
  })

  it('gets excited when a dish is ready', () => {
    expect(vendorLook({ ...base, excitedSec: 0.5, cooking: true }).mood).toBe('excited')
  })
})

describe('auntieTarget', () => {
  const base = { vendorX: 50, gapLeft: 18, gapRight: 18, min: 20, max: 92 }

  it('walks to her goal when the vendor is not in the way', () => {
    expect(auntieTarget({ ...base, goal: 80, at: 88 })).toBe(80)
  })

  it('stops beside the vendor rather than walking through them', () => {
    expect(auntieTarget({ ...base, goal: 30, at: 88 })).toBe(68)
    expect(auntieTarget({ ...base, goal: 80, at: 22 })).toBe(32)
  })

  it('keeps clear of the wok on the side the vendor holds it', () => {
    expect(auntieTarget({ ...base, gapRight: 30, goal: 60, at: 88 })).toBe(80)
  })

  it('moves to the other side when there is no room on hers', () => {
    expect(auntieTarget({ ...base, vendorX: 88, goal: 92, at: 92 })).toBe(70)
  })

  it('stays inside the cart', () => {
    expect(auntieTarget({ ...base, goal: 200, at: 88 })).toBe(92)
  })
})

describe('cookTarget', () => {
  it('is absent until a chef is hired', () => {
    expect(cookTarget([st(10, { cooking: true }), st(30)])).toBeNull()
  })
  it('goes to a chef station that is cooking', () => {
    expect(cookTarget([st(10, { hasChef: true }), st(30, { hasChef: true, cooking: true })])).toBe(30)
  })
  it('waits at the first chef station when none is cooking', () => {
    expect(cookTarget([st(10), st(30, { hasChef: true }), st(50, { hasChef: true })])).toBe(30)
  })
})
