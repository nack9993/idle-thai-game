import { describe, expect, it } from 'vitest'
import { BASE_PATIENCE_SEC, STATION_BY_ID, UPGRADES } from '../../src/core/data'
import { hireChef, hireManager } from '../../src/core/actions'
import { D } from '../../src/core/decimal'
import { offlineIncomePerSec } from '../../src/core/offline'
import {
  cookSec, cookSecFor, globalMultiplier, levelCost, milestonesReached, patienceSec, profitPerDish, seatCapacity, spawnIntervalSec, steadyDishesPerSec, steadyIncomePerSec, tierValue, upgradeCost,
} from '../../src/core/economy'
import { createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'

const mooPing = STATION_BY_ID['moo-ping']
const somTam = STATION_BY_ID['som-tam']

function makeState(over: Partial<GameState> = {}): GameState {
  return { ...createInitialState(0), ...over }
}

describe('steadyDishesPerSec', () => {
  it('follows the customers when the cooks keep up', () => {
    const s = makeState()
    expect(steadyDishesPerSec(s, false)).toBeCloseTo(1 / spawnIntervalSec(s))
  })

  it('follows the cooks when the customers come faster', () => {
    const s = makeState({ boosts: { rush: 60 } })
    expect(spawnIntervalSec(s)).toBeLessThan(cookSec(mooPing, 1))
    expect(steadyDishesPerSec(s, false)).toBeCloseTo(1 / cookSec(mooPing, 1))
  })

  it('never outnumbers the customers, even when the pricier dish holds the income back', () => {
    const s = makeState()
    s.stations['som-tam'].level = 1
    expect(steadyDishesPerSec(s, false)).toBeCloseTo(1 / spawnIntervalSec(s))
  })

  it('times the price of a dish gives the income', () => {
    const s = makeState()
    const price = profitPerDish(mooPing, 1).mul(globalMultiplier(s))
    expect(price.mul(steadyDishesPerSec(s, false)).toNumber()).toBeCloseTo(steadyIncomePerSec(s, false).toNumber())
  })

  it('is zero when nobody cooks', () => {
    expect(steadyDishesPerSec(makeState(), true)).toBe(0)
  })
})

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

  it('income boost doubles globalMultiplier', () => {
    const s = makeState()
    const base = globalMultiplier(s).toNumber()
    s.boosts.income = 10
    expect(globalMultiplier(s).toNumber()).toBe(base * 2)
  })

  it('rush boost halves spawnIntervalSec', () => {
    const s = makeState()
    const base = spawnIntervalSec(s)
    s.boosts.rush = 10
    expect(spawnIntervalSec(s)).toBe(base / 2)
  })

  it('speed boost halves cookSecFor but not cookSec', () => {
    const s = makeState()
    s.boosts.speed = 10
    expect(cookSecFor(s, somTam, 1)).toBe(somTam.baseCookSec / 2)
    expect(cookSec(somTam, 1)).toBe(somTam.baseCookSec)
    delete s.boosts.speed
    expect(cookSecFor(s, somTam, 1)).toBe(somTam.baseCookSec)
  })

  it('offlineIncomePerSec is unchanged by the steady-income refactor', () => {
    const s = createInitialState(0)
    s.cash = D(1e9)
    s.stations['moo-ping'].level = 30
    s.stations['som-tam'].level = 12
    s.stations['pad-thai'].level = 5
    hireChef(s, 'moo-ping')
    hireChef(s, 'som-tam')
    hireManager(s)
    s.upgrades.promo = 2
    s.upgrades.tips = 1
    s.stars = 3
    expect(offlineIncomePerSec(s).toNumber()).toBeCloseTo(87.75)
  })
})
