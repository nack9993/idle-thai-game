import { describe, expect, it } from 'vitest'
import { claimOfflineBonus, prestige } from '../../src/core/actions'
import { AD_DAILY_CAP, BASE_OFFLINE_CAP_SEC, LOCATIONS, MARKET_SHARE, STARTER_OFFLINE_CAP_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { globalMultiplier, steadyDishesPerSec, steadyIncomePerSec } from '../../src/core/economy'
import { offlineCapSec } from '../../src/core/offline'
import { adsLeft, grantPerk, grantTimeWarp, hasPerk, recordAd, setPerks, timeWarpCash, timeWarpDishes } from '../../src/core/perks'
import { deserialize, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'

const DAY = 86_400_000

describe('perks', () => {
  it('a new game owns none', () => {
    const s = createInitialState(0)
    expect(hasPerk(s, 'vip')).toBe(false)
    expect(hasPerk(s, 'doubleIncome')).toBe(false)
    expect(hasPerk(s, 'starter')).toBe(false)
  })

  it('doubleIncome doubles the global multiplier', () => {
    const s = createInitialState(0)
    const before = globalMultiplier(s).toNumber()
    grantPerk(s, 'doubleIncome')
    expect(globalMultiplier(s).toNumber()).toBeCloseTo(before * 2)
  })

  it('starter hires the manager and raises the offline cap', () => {
    const s = createInitialState(0)
    expect(offlineCapSec(s)).toBe(BASE_OFFLINE_CAP_SEC)
    grantPerk(s, 'starter')
    expect(s.hasManager).toBe(true)
    expect(offlineCapSec(s)).toBe(STARTER_OFFLINE_CAP_SEC)
  })

  it('perks survive a move, and starter keeps the manager hired at the new location', () => {
    const s = createInitialState(0)
    grantPerk(s, 'starter')
    grantPerk(s, 'vip')
    s.cash = D(LOCATIONS[1].leaseCost)
    expect(prestige(s, 1000)).toBe(true)
    expect(hasPerk(s, 'starter')).toBe(true)
    expect(hasPerk(s, 'vip')).toBe(true)
    expect(s.hasManager).toBe(true)
  })

  it('setPerks replaces the owned set (store is the source of truth), keeping a manager bought with cash', () => {
    const s = createInitialState(0)
    grantPerk(s, 'vip')
    s.hasManager = true
    setPerks(s, ['doubleIncome'])
    expect(hasPerk(s, 'vip')).toBe(false)
    expect(hasPerk(s, 'doubleIncome')).toBe(true)
    expect(s.hasManager).toBe(true)
  })

  it('perks and the ad counter round-trip through a save', () => {
    const s = createInitialState(0)
    grantPerk(s, 'doubleIncome')
    recordAd(s, 5 * DAY)
    const back = deserialize(serialize(s))!
    expect(hasPerk(back, 'doubleIncome')).toBe(true)
    expect(adsLeft(back, 5 * DAY)).toBe(AD_DAILY_CAP - 1)
  })

  it('a save from before perks loads with none', () => {
    const s = createInitialState(0) as unknown as Record<string, unknown>
    delete s.perks
    delete s.adsToday
    const back = deserialize(serialize(s as never))!
    expect(back.perks).toEqual({})
    expect(adsLeft(back, 0)).toBe(AD_DAILY_CAP)
  })

  it('a save with an unknown perk is rejected', () => {
    const s = createInitialState(0) as unknown as Record<string, unknown>
    s.perks = { godMode: true }
    expect(deserialize(serialize(s as never))).toBeNull()
  })
})

describe('daily ad cap', () => {
  it('counts down within a day and resets the next day', () => {
    const s = createInitialState(0)
    for (let i = 0; i < AD_DAILY_CAP; i++) recordAd(s, 3 * DAY + i)
    expect(adsLeft(s, 3 * DAY + 100)).toBe(0)
    expect(adsLeft(s, 4 * DAY)).toBe(AD_DAILY_CAP)
    recordAd(s, 4 * DAY)
    expect(adsLeft(s, 4 * DAY + 1)).toBe(AD_DAILY_CAP - 1)
  })
})

describe('time warp', () => {
  function running() {
    const s = createInitialState(0)
    s.stations['moo-ping'].level = 10
    s.stations['som-tam'].level = 5
    return s
  }

  it('pays the hours of steady income at market prices', () => {
    const s = running()
    const expected = steadyIncomePerSec(s, false).mul(4 * 3600).mul(1 - MARKET_SHARE)
    expect(timeWarpCash(s, 4).toNumber()).toBeCloseTo(expected.toNumber())
  })

  it('counts the dishes behind that income, in whole dishes', () => {
    const s = running()
    expect(timeWarpDishes(s, 4)).toBe(Math.round(steadyDishesPerSec(s, false) * 4 * 3600))
  })

  it('adds the cash to cash and earnings', () => {
    const s = running()
    const amount = grantTimeWarp(s, 12)
    expect(amount.gt(0)).toBe(true)
    expect(s.cash.toNumber()).toBeCloseTo(amount.toNumber())
    expect(s.runEarned.toNumber()).toBeCloseTo(amount.toNumber())
    expect(s.lifetimeEarned.toNumber()).toBeCloseTo(amount.toNumber())
  })
})

describe('offline bonus', () => {
  it('pays the offline reward once more, counted as earnings', () => {
    const s = createInitialState(0)
    claimOfflineBonus(s, D(500))
    expect(s.cash.toNumber()).toBe(500)
    expect(s.runEarned.toNumber()).toBe(500)
    expect(s.lifetimeEarned.toNumber()).toBe(500)
  })

  it('ignores a non-positive amount', () => {
    const s = createInitialState(0)
    claimOfflineBonus(s, D(0))
    expect(s.cash.toNumber()).toBe(0)
  })
})
