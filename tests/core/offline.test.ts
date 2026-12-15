import { describe, expect, it } from 'vitest'
import { CROPS, STATION_BY_ID, VISITOR_MIN_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { globalMultiplier, profitPerDish } from '../../src/core/economy'
import { applyOffline, offlineIncomePerSec } from '../../src/core/offline'
import { isRipe, pantryCap, recipeFor } from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'
import { stock } from './stock'

const HOUR = 3600_000

function managedState(lastSavedAt: number) {
  const s = createInitialState(lastSavedAt)
  s.hasManager = true
  s.stations['moo-ping'].hasChef = true
  return stock(s)
}

function emptyPantryState(lastSavedAt: number) {
  const s = managedState(lastSavedAt)
  for (const id of Object.keys(s.pantry) as (keyof typeof s.pantry)[]) s.pantry[id] = 0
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

describe('offline ingredients and farm', () => {
  it('offline earns 70% of the old amount with an empty pantry', () => {
    const full = applyOffline(managedState(0), 100_000).earned.toNumber()
    const empty = applyOffline(emptyPantryState(0), 100_000).earned.toNumber()
    expect(empty).toBeCloseTo(full * 0.7, 6)
  })

  it('offline uses pantry stock first', () => {
    const s = emptyPantryState(0)
    for (const id of Object.keys(s.pantry) as (keyof typeof s.pantry)[]) s.pantry[id] = 1000
    const full = applyOffline(managedState(0), 100_000).earned.toNumber()
    const r = applyOffline(s, 100_000)
    expect(r.earned.toNumber()).toBeCloseTo(full, 6)
    // One chef station: dishes = gross / payout of one dish; each dish takes its recipe.
    const payout = profitPerDish(STATION_BY_ID['moo-ping'], 1).mul(globalMultiplier(s)).toNumber()
    const dishes = full / payout
    const recipe = recipeFor(s, 'moo-ping')
    for (const [id, need] of Object.entries(recipe) as [keyof typeof s.pantry, number][]) {
      expect(1000 - s.pantry[id]).toBe(Math.floor(dishes * need))
    }
    for (const n of Object.values(s.pantry)) expect(Number.isInteger(n)).toBe(true)
  })

  it('farmhand offline harvest respects the cap', () => {
    const s = emptyPantryState(0)
    s.hasManager = false // no income, so nothing is drawn from the harvest
    s.farm.hasFarmhand = true
    s.stations['som-tam'].level = 1 // som-tam uses herb; moo-ping uses pork
    s.farm.plots[0] = { crop: 'herb', plantedAtSec: 0 }
    s.farm.pens.pork.startedAtSec = 0
    applyOffline(s, 2 * HOUR)
    expect(s.pantry.herb).toBe(pantryCap(s))
    expect(s.pantry.pork).toBe(pantryCap(s))
    const now = s.worldTimeSec
    expect(s.farm.plots[0].crop).toBe('herb')
    expect(now - s.farm.plots[0].plantedAtSec).toBeGreaterThanOrEqual(0)
    expect(now - s.farm.plots[0].plantedAtSec).toBeLessThan(CROPS.herb.growSec)
    expect(now - s.farm.pens.pork.startedAtSec!).toBeGreaterThanOrEqual(0)
    expect(now - s.farm.pens.pork.startedAtSec!).toBeLessThan(CROPS.pork.growSec)
    for (const n of Object.values(s.pantry)) expect(Number.isNaN(n)).toBe(false)
  })

  it('farmhand leaves a plot empty when no open dish uses its crop', () => {
    const s = emptyPantryState(0)
    s.hasManager = false // no income, so nothing is drawn from the harvest
    s.farm.hasFarmhand = true // soi with only moo-ping open: pork is used, rice and seafood are not
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    s.farm.pens.seafood.startedAtSec = 0
    s.farm.pens.pork.startedAtSec = 0
    applyOffline(s, 2 * HOUR)
    expect(s.pantry.rice).toBe(CROPS.rice.yield) // first cycle only
    expect(s.farm.plots[0].crop).toBeNull()
    expect(s.pantry.seafood).toBe(CROPS.seafood.yield)
    expect(s.farm.pens.seafood.startedAtSec).toBeNull()
    expect(s.farm.pens.pork.startedAtSec).not.toBeNull()
  })

  it('without a farmhand, crops ripen offline but are not harvested', () => {
    const s = emptyPantryState(0)
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    applyOffline(s, HOUR)
    expect(s.pantry.rice).toBe(0)
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(isRipe(s, 0)).toBe(true)
  })
})
