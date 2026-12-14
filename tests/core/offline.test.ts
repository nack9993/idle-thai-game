import { describe, expect, it } from 'vitest'
import { VISITOR_MIN_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { applyOffline, offlineIncomePerSec } from '../../src/core/offline'
import { createInitialState } from '../../src/core/state'

const HOUR = 3600_000

function managedState(lastSavedAt: number) {
  const s = createInitialState(lastSavedAt)
  s.hasManager = true
  s.stations['moo-ping'].hasChef = true
  return s
}

describe('offline earnings', () => {
  it('earns nothing without a manager', () => {
    const s = createInitialState(0)
    s.stations['moo-ping'].hasChef = true
    expect(applyOffline(s, 100_000).earned.toNumber()).toBe(0)
  })

  it('earns min(capacity, demand) per second', () => {
    const s = managedState(0)
    // capacity 1/2 = 0.5/s, demand (1/3) * 1 * 1 ≈ 0.333/s
    expect(offlineIncomePerSec(s).toNumber()).toBeCloseTo(1 / 3)
    const r = applyOffline(s, 100_000)
    expect(r.seconds).toBe(100)
    expect(r.earned.toNumber()).toBeCloseTo(33.33, 1)
    expect(s.cash.toNumber()).toBeCloseTo(33.33, 1)
    expect(s.runEarned.toNumber()).toBeCloseTo(33.33, 1)
    expect(s.lastSavedAt).toBe(100_000)
  })

  it('caps the offline window at 2 hours', () => {
    const s = managedState(0)
    expect(applyOffline(s, 10 * HOUR).seconds).toBe(7200)
  })

  it('advances the world clock by the whole gap, past the income cap', () => {
    const s = managedState(0)
    s.worldTimeSec = 30
    applyOffline(s, 10 * HOUR)
    expect(s.worldTimeSec).toBe(30 + 36_000)
  })

  it('does not rewind the world clock when lastSavedAt is in the future', () => {
    const s = managedState(2 * HOUR)
    s.worldTimeSec = 30
    applyOffline(s, HOUR)
    expect(s.worldTimeSec).toBe(30)
  })

  it('gives nothing and resets the clock when lastSavedAt is in the future', () => {
    const now = 5 * HOUR
    const s = managedState(now + HOUR)
    s.cash = D(10)
    const r = applyOffline(s, now)
    expect(r.seconds).toBe(0)
    expect(r.earned.toNumber()).toBe(0)
    expect(s.cash.toNumber()).toBe(10)
    expect(s.lastSavedAt).toBe(now)
  })

  it('offline income ignores an income boost', () => {
    const a = managedState(0)
    const b = managedState(0)
    b.boosts.income = 100
    expect(applyOffline(b, 50_000).earned.eq(applyOffline(a, 50_000).earned)).toBe(true)
  })

  it('a short gap keeps the rest of a boost', () => {
    const s = managedState(0)
    s.boosts.income = 120
    applyOffline(s, 30_000)
    expect(s.boosts.income).toBeCloseTo(90)
  })

  it('a long gap ends boosts and an unengaged visitor', () => {
    const s = managedState(0)
    s.boosts.rush = 120
    s.visitor = { boost: 'cash', remainingSec: 20, engaged: false }
    applyOffline(s, 600_000)
    expect(s.boosts).toEqual({})
    expect(s.visitor).toBeNull()
    expect(s.visitorTimerSec).toBeGreaterThanOrEqual(VISITOR_MIN_SEC)
  })

  it('an engaged visitor waits through a gap (the player is watching their ad)', () => {
    const s = managedState(0)
    s.visitor = { boost: 'cash', remainingSec: 20, engaged: true }
    applyOffline(s, 60_000)
    expect(s.visitor).not.toBeNull()
  })
})
