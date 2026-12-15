import { describe, expect, it } from 'vitest'
import { sellIngredient } from '../../src/core/actions'
import { MARKET_SHARE, SELL_SHARE } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { dishesUsing, sellPrice, unitValue } from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'

/** Soi with som-tam (papaya 1, chili 1; ฿8) and pad-thai (flour, shrimp, poultry; ฿60) open at level 1. */
function soi() {
  const s = createInitialState(0)
  s.stations['som-tam'].level = 1
  s.stations['pad-thai'].level = 1
  return s
}

describe('unitValue', () => {
  it('is the market cut the unit saves in the best-paying open dish that uses it', () => {
    const s = soi()
    expect(unitValue(s, 'poultry').toNumber()).toBeCloseTo((60 / 3) * MARKET_SHARE)
    expect(unitValue(s, 'papaya').toNumber()).toBeCloseTo((8 / 2) * MARKET_SHARE)
    expect(unitValue(s, 'pork').toNumber()).toBeCloseTo(1 * MARKET_SHARE)
  })

  it('values an ingredient no open dish uses at the lowest-paying open dish', () => {
    const s = soi()
    expect(dishesUsing(s, 'tea')).toEqual([])
    expect(unitValue(s, 'tea').toNumber()).toBeCloseTo(1 * MARKET_SHARE)
  })

  it('is 0 with no open station', () => {
    const s = createInitialState(0)
    s.stations['moo-ping'].level = 0
    expect(unitValue(s, 'pork').toNumber()).toBe(0)
  })

  it('scales with the location multiplier and follows its menu', () => {
    const s = createInitialState(0)
    s.locationIndex = 1
    expect(unitValue(s, 'pork').toNumber()).toBeCloseTo(3 * MARKET_SHARE)
  })
})

describe('dishesUsing', () => {
  it('lists open stations using the ingredient with units per dish', () => {
    const s = soi()
    expect(dishesUsing(s, 'chili').map(({ def, units }) => [def.id, units])).toEqual([['som-tam', 1]])
    expect(dishesUsing(s, 'flour').map(({ def, units }) => [def.id, units])).toEqual([['pad-thai', 1]])
  })
})

describe('sellIngredient', () => {
  it('sells up to the stock, pays sellPrice into cash only', () => {
    const s = soi()
    s.pantry.chili = 7
    const before = s.runEarned
    const paid = sellIngredient(s, 'chili', 10)
    expect(s.pantry.chili).toBe(0)
    expect(paid?.toNumber()).toBeCloseTo(sellPrice(soi(), 'chili', 7).toNumber())
    expect(s.cash.toNumber()).toBeCloseTo(paid!.toNumber())
    expect(s.runEarned).toBe(before)
    expect(s.lifetimeEarned.eq(D(0))).toBe(true)
  })

  it('returns null and changes nothing with an empty shelf', () => {
    const s = soi()
    expect(sellIngredient(s, 'tea', 10)).toBeNull()
    expect(s.cash.eq(D(0))).toBe(true)
  })

  it('pays less for a unit than it saves when cooked', () => {
    const s = soi()
    expect(SELL_SHARE).toBeLessThan(1)
    expect(sellPrice(s, 'chili', 1).lt(unitValue(s, 'chili'))).toBe(true)
  })
})
