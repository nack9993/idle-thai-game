import { describe, expect, it } from 'vitest'
import { DAY_SEC } from '../../src/core/data'
import { dayNumber, hourOfDay } from '../../src/core/daytime'
import { extraTime, withHour } from '../../src/ui/dev/devTime'

describe('withHour', () => {
  it('sets the clock and keeps the day', () => {
    const t = DAY_SEC * 3 + 123
    for (const h of [0, 6, 12, 18, 23.5]) {
      const r = withHour(t, h)
      expect(hourOfDay(r)).toBeCloseTo(h)
      expect(dayNumber(r)).toBe(dayNumber(t))
    }
  })

  it('wraps 24 to midnight', () => {
    expect(hourOfDay(withHour(0, 24))).toBeCloseTo(0)
  })
})

describe('extraTime', () => {
  it('adds nothing at normal speed and the rest at higher speeds', () => {
    expect(extraTime(0.1, 1)).toBe(0)
    expect(extraTime(0.1, 10)).toBeCloseTo(0.9)
  })
})
