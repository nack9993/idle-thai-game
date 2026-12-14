import { describe, expect, it } from 'vitest'
import { BASE_PATIENCE_SEC, STATION_BY_ID, UPGRADES } from '../../src/core/data'
import {
  cookSec, globalMultiplier, levelCost, milestonesReached, patienceSec, profitPerDish, seatCapacity, spawnIntervalSec, tierValue, upgradeCost,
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

  it('prices decor by tier and stops at the last tier', () => {
    expect(upgradeCost('seats', 0).toNumber()).toBe(UPGRADES.seats.tiers[0].cost)
    expect(upgradeCost('seats', 2).toNumber()).toBe(UPGRADES.seats.tiers[2].cost)
    expect(upgradeCost('seats', 3).toNumber()).toBe(Infinity)
  })

  it('gives nothing at tier 0 and each tier total after', () => {
    expect(tierValue('tips', 0)).toBe(1)
    expect(tierValue('seats', 0)).toBe(0)
    expect(tierValue('tips', 2)).toBe(UPGRADES.tips.tiers[1].value)
  })

  it('adds shade seconds to patience', () => {
    expect(patienceSec(makeState())).toBe(BASE_PATIENCE_SEC)
    expect(patienceSec(makeState({ upgrades: { seats: 0, promo: 0, tips: 0, shade: 3 } }))).toBe(BASE_PATIENCE_SEC + 60)
  })

  it('applies tips decor to the global multiplier', () => {
    expect(globalMultiplier(makeState({ upgrades: { seats: 0, promo: 0, tips: 3, shade: 0 } })).toNumber()).toBeCloseTo(3)
  })

  it('applies stars to the global multiplier', () => {
    expect(globalMultiplier(makeState({ stars: 10 })).toNumber()).toBeCloseTo(2)
  })

  it('derives seats and spawn interval from upgrades', () => {
    expect(seatCapacity(makeState({ upgrades: { seats: 1, promo: 0, tips: 0, shade: 0 } }))).toBe(5)
    expect(spawnIntervalSec(makeState({ upgrades: { seats: 0, promo: 2, tips: 0, shade: 0 } }))).toBeCloseTo(3 / UPGRADES.promo.tiers[1].value)
  })

  it('brings customers faster for every unlocked dish, so unlocking never dilutes income', () => {
    const s = makeState({ upgrades: { seats: 0, promo: 2, tips: 0, shade: 0 } })
    s.stations['som-tam'].level = 1
    expect(spawnIntervalSec(s)).toBeCloseTo(3 / UPGRADES.promo.tiers[1].value / 2)
  })
})
