import { describe, expect, it } from 'vitest'
import { DAY_SEC } from '../../src/core/data'
import { darkness, dayNumber, hourOfDay, isNight } from '../../src/core/daytime'

const atHour = (h: number) => (((h - 6 + 24) % 24) / 24) * DAY_SEC

describe('daytime', () => {
  it('counts days from 1', () => {
    expect(dayNumber(0)).toBe(1)
    expect(dayNumber(DAY_SEC - 1)).toBe(1)
    expect(dayNumber(DAY_SEC)).toBe(2)
    expect(dayNumber(DAY_SEC * 41 + 5)).toBe(42)
  })

  it('starts at 06:00 and wraps each day', () => {
    expect(hourOfDay(0)).toBe(6)
    expect(hourOfDay(DAY_SEC / 4)).toBeCloseTo(12)
    expect(hourOfDay(DAY_SEC * 0.75)).toBeCloseTo(0)
    expect(hourOfDay(DAY_SEC * 3)).toBeCloseTo(6)
  })

  it('is light by day and dark at night', () => {
    expect(darkness(12)).toBe(0)
    expect(darkness(8)).toBe(0)
    expect(darkness(0)).toBe(1)
    expect(darkness(22)).toBe(1)
    expect(darkness(4)).toBe(1)
    expect(isNight(hourOfDay(atHour(23)))).toBe(true)
    expect(isNight(hourOfDay(atHour(13)))).toBe(false)
  })

  it('fades smoothly through dusk and dawn', () => {
    const dusk = [17, 17.5, 18, 18.5, 19].map(darkness)
    for (let i = 1; i < dusk.length; i++) expect(dusk[i]).toBeGreaterThan(dusk[i - 1])
    const dawn = [5, 5.5, 6, 6.5, 7].map(darkness)
    for (let i = 1; i < dawn.length; i++) expect(dawn[i]).toBeLessThan(dawn[i - 1])
    expect(darkness(18)).toBeCloseTo(0.5)
  })
})
