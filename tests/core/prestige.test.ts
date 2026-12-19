import { describe, expect, it } from 'vitest'
import { prestige } from '../../src/core/actions'
import { FIRST_VISITOR_SEC, LOCATIONS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { canPrestige, prestigeStarsFor } from '../../src/core/offline'
import { createInitialState, starterPantry } from '../../src/core/state'

describe('prestige', () => {
  const req = LOCATIONS[1].leaseCost

  it('starts free and charges a growing lease for each later location', () => {
    expect(LOCATIONS[0].leaseCost).toBe(0)
    for (let i = 2; i < LOCATIONS.length; i++) expect(LOCATIONS[i].leaseCost).toBeGreaterThan(LOCATIONS[i - 1].leaseCost)
  })

  it('needs the next lease in cash on hand, not just in earnings', () => {
    const s = createInitialState(0)
    s.runEarned = D(req * 10)
    s.cash = D(req - 1)
    expect(canPrestige(s)).toBe(false)
    expect(prestige(s, 0)).toBe(false)
    s.cash = D(req)
    expect(canPrestige(s)).toBe(true)
  })

  it('awards 10 stars when the run earned the lease, scaling with the square root beyond it', () => {
    const s = createInitialState(0)
    s.runEarned = D(req)
    expect(prestigeStarsFor(s)).toBe(10)
    s.runEarned = D(req * 4)
    expect(prestigeStarsFor(s)).toBe(20)
  })

  it('moves to the next location and resets the run', () => {
    const s = createInitialState(0, 9)
    s.runEarned = D(req)
    s.lifetimeEarned = D(req * 2)
    s.cash = D(req + 12345)
    s.stations['som-tam'].level = 5
    s.hasWaiter = true
    s.worldTimeSec = 4321
    const stars = prestigeStarsFor(s)
    expect(prestige(s, 777)).toBe(true)
    expect(s.stars).toBe(stars)
    expect(s.locationIndex).toBe(1)
    expect(s.cash.toNumber()).toBe(0)
    expect(s.runEarned.toNumber()).toBe(0)
    expect(s.lifetimeEarned.toNumber()).toBe(req * 2)
    expect(s.stations['moo-ping'].level).toBe(1)
    expect(s.stations['som-tam'].level).toBe(0)
    expect(s.hasWaiter).toBe(false)
    expect(s.lastSavedAt).toBe(777)
    expect(s.worldTimeSec).toBe(4321)
  })

  it('cannot prestige from the last location', () => {
    const s = createInitialState(0)
    s.locationIndex = LOCATIONS.length - 1
    s.cash = D('1e300')
    expect(canPrestige(s)).toBe(false)
  })

  it('move clears boosts and the visitor, keeps eventSeed', () => {
    const s = createInitialState(0, 3)
    s.cash = D(req)
    s.boosts = { income: 50, speed: 10 }
    s.visitor = { boost: 'rush', remainingSec: 5, engaged: false }
    s.eventSeed = 12345
    expect(prestige(s, 0)).toBe(true)
    expect(s.boosts).toEqual({})
    expect(s.visitor).toBeNull()
    expect(s.visitorTimerSec).toBe(FIRST_VISITOR_SEC)
    expect(s.eventSeed).toBe(12345)
  })

  it('prestige keeps plots, barn and farmhand but not plants or animals, resets pantry to the new location\'s starter stock and clears stations', () => {
    const s = createInitialState(0)
    s.cash = D(req)
    s.farm.plots.push({ crop: null, level: 0, startedAtSec: 0 })
    s.farm.plots[0] = { crop: 'rice', level: 2, startedAtSec: 5 }
    s.farm.pens.pork = { level: 3, startedAtSec: 7 }
    s.farm.barn = 1
    s.farm.hasFarmhand = true
    s.pantry.pork = 10
    s.stations['moo-ping'].cooking = { customerId: 1, remainingSec: 2, marketUnits: 1 }
    expect(prestige(s, 0)).toBe(true)
    expect(s.farm.plots).toEqual([0, 1, 2].map(() => ({ crop: null, level: 0, startedAtSec: 0 })))
    expect(Object.values(s.farm.pens).every((p) => p.level === 0)).toBe(true)
    expect(s.farm.barn).toBe(1)
    expect(s.farm.hasFarmhand).toBe(true)
    expect(s.pantry).toEqual(starterPantry(1))
    expect(s.stations['moo-ping'].cooking).toBeNull()
  })
})
