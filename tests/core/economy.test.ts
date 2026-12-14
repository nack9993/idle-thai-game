import { describe, expect, it } from 'vitest'
import { STATION_BY_ID } from '../../src/core/data'
import {
  cookSec, globalMultiplier, levelCost, milestonesReached, profitPerDish, seatCapacity, spawnIntervalSec, upgradeCost,
} from '../../src/core/economy'
import { createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'

const mooPing = STATION_BY_ID['moo-ping']
const somTam = STATION_BY_ID['som-tam']

function makeState(over: Partial<GameState> = {}): GameState {
  return { ...createInitialState(0), ...over }
}

describe('economy', () => {
  it('counts milestones reached', () => {
    expect(milestonesReached(24)).toBe(0)
    expect(milestonesReached(25)).toBe(1)
    expect(milestonesReached(100)).toBe(3)
  })

  it('doubles profit at levels 50 and 100', () => {
    expect(profitPerDish(mooPing, 1).toNumber()).toBe(1)
    expect(profitPerDish(mooPing, 49).toNumber()).toBe(49)
    expect(profitPerDish(mooPing, 50).toNumber()).toBe(100)
    expect(profitPerDish(mooPing, 100).toNumber()).toBe(400)
  })

  it('halves cook time at level 25', () => {
    expect(cookSec(mooPing, 24)).toBe(2)
    expect(cookSec(mooPing, 25)).toBe(1)
  })

  it('prices unlocks and level-ups', () => {
    expect(levelCost(somTam, 0).toNumber()).toBe(somTam.unlockCost)
    expect(levelCost(mooPing, 1).toNumber()).toBe(5)
    expect(levelCost(mooPing, 2).toNumber()).toBeCloseTo(5.75)
  })

  it('prices upgrades exponentially', () => {
    expect(upgradeCost('seats', 2).toNumber()).toBe(450)
  })

  it('applies stars to the global multiplier', () => {
    expect(globalMultiplier(makeState({ stars: 10 })).toNumber()).toBeCloseTo(2)
  })

  it('derives seats and spawn interval from upgrades', () => {
    expect(seatCapacity(makeState({ upgrades: { seats: 2, promo: 0, tips: 0 } }))).toBe(5)
    expect(spawnIntervalSec(makeState({ upgrades: { seats: 0, promo: 4, tips: 0 } }))).toBe(1.5)
  })

  it('brings customers faster for every unlocked dish, so unlocking never dilutes income', () => {
    const s = makeState({ upgrades: { seats: 0, promo: 4, tips: 0 } })
    s.stations['som-tam'].level = 1
    expect(spawnIntervalSec(s)).toBe(0.75)
  })
})
