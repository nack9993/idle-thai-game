import { describe, expect, it } from 'vitest'
import { prestige } from '../../src/core/actions'
import { LOCATIONS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { canPrestige, prestigeStarsFor } from '../../src/core/offline'
import { createInitialState } from '../../src/core/state'

describe('prestige', () => {
  const req = LOCATIONS[0].prestigeRequirement

  it('unlocks once run earnings reach the location requirement', () => {
    const s = createInitialState(0)
    s.runEarned = D(req - 1)
    expect(canPrestige(s)).toBe(false)
    expect(prestige(s, 0)).toBe(false)
    s.runEarned = D(req)
    expect(canPrestige(s)).toBe(true)
  })

  it('awards 10 stars at the requirement, scaling with the square root beyond it', () => {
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
    s.cash = D(12345)
    s.stations['som-tam'].level = 5
    s.hasWaiter = true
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
  })

  it('cannot prestige from the last location', () => {
    const s = createInitialState(0)
    s.locationIndex = LOCATIONS.length - 1
    s.runEarned = D('1e300')
    expect(canPrestige(s)).toBe(false)
  })
})
