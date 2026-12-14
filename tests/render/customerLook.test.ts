import { PATIENCE_SEC } from '../../src/core/data'
import { describe, expect, it } from 'vitest'
import { ANGRY_SEC, BORED_SEC, facingFor, queueFeeling, queueView, patienceLeft, patienceTone } from '../../src/render/customerLook'

describe('queueFeeling', () => {
  it('goes neutral → bored → angry as the wait grows', () => {
    expect(queueFeeling(0, false)).toEqual({ mood: 'neutral', emote: null })
    expect(queueFeeling(BORED_SEC, false)).toEqual({ mood: 'bored', emote: 'dots' })
    expect(queueFeeling(ANGRY_SEC, false)).toEqual({ mood: 'angry', emote: 'anger' })
  })

  it('a ready dish beats impatience', () => {
    expect(queueFeeling(ANGRY_SEC + 10, true)).toEqual({ mood: 'excited', emote: 'excl' })
  })
})

describe('facingFor', () => {
  it('uses side views for sideways moves', () => {
    expect(facingFor(-10, 3)).toBe('left')
    expect(facingFor(10, -3)).toBe('right')
  })

  it('uses back/front for mostly vertical moves', () => {
    expect(facingFor(1, -10)).toBe('back')
    expect(facingFor(1, 10)).toBe('front')
  })
})

describe('queueView', () => {
  it('mostly faces the cart and sometimes glances sideways', () => {
    const views = Array.from({ length: 200 }, (_, i) => queueView(i * 0.1, 7))
    const back = views.filter((v) => v === 'back').length
    expect(back).toBeGreaterThan(140)
    expect(back).toBeLessThan(200)
    expect(views.some((v) => v === 'left' || v === 'right')).toBe(true)
  })
})

describe('patience bar', () => {
  it('runs from full on arrival to empty at the walk-out time, clamped', () => {
    expect(patienceLeft(0)).toBe(1)
    expect(patienceLeft(PATIENCE_SEC / 2)).toBeCloseTo(0.5)
    expect(patienceLeft(PATIENCE_SEC)).toBe(0)
    expect(patienceLeft(PATIENCE_SEC * 2)).toBe(0)
  })

  it('turns from ok to low to critical as it drains', () => {
    expect(patienceTone(1)).toBe('ok')
    expect(patienceTone(0.4)).toBe('low')
    expect(patienceTone(0.1)).toBe('critical')
  })
})
