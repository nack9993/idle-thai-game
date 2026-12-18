import { describe, expect, it } from 'vitest'
import { buyStationLevel, buyUpgrade, hireChef, hireManager, hireWaiter } from '../../src/core/actions'
import { STATION_BY_ID, UNLOCK_DISHES } from '../../src/core/data'
import { pantryCap } from '../../src/core/farm'
import { D } from '../../src/core/decimal'
import { createInitialState } from '../../src/core/state'

describe('createInitialState', () => {
  it('starts with only moo-ping at level 1 and no cash', () => {
    const s = createInitialState(1000)
    expect(s.cash.toNumber()).toBe(0)
    expect(s.stations['moo-ping'].level).toBe(1)
    expect(s.stations['som-tam'].level).toBe(0)
    expect(s.lastSavedAt).toBe(1000)
    expect(s.queue).toEqual([])
  })
})

describe('purchases', () => {
  it('refuses a level-up without enough cash and changes nothing', () => {
    const s = createInitialState(0)
    s.cash = D(4)
    expect(buyStationLevel(s, 'moo-ping')).toBe(false)
    expect(s.cash.toNumber()).toBe(4)
    expect(s.stations['moo-ping'].level).toBe(1)
  })

  it('buys a level once and refuses the immediate repeat', () => {
    const s = createInitialState(0)
    s.cash = D(5)
    expect(buyStationLevel(s, 'moo-ping')).toBe(true)
    expect(s.stations['moo-ping'].level).toBe(2)
    expect(s.cash.toNumber()).toBe(0)
    expect(buyStationLevel(s, 'moo-ping')).toBe(false)
    expect(s.cash.gte(0)).toBe(true)
  })

  it('unlocks som-tam at exactly its unlock cost', () => {
    const s = createInitialState(0)
    const cost = STATION_BY_ID['som-tam'].unlockCost
    s.cash = D(cost - 1)
    expect(buyStationLevel(s, 'som-tam')).toBe(false)
    s.cash = D(cost)
    expect(buyStationLevel(s, 'som-tam')).toBe(true)
    expect(s.stations['som-tam'].level).toBe(1)
  })

  it('stocks a newly opened dish with UNLOCK_DISHES of each ingredient, up to the shelf cap', () => {
    const s = createInitialState(0)
    s.pantry.chili = 55
    s.cash = D(STATION_BY_ID['som-tam'].unlockCost)
    expect(buyStationLevel(s, 'som-tam')).toBe(true)
    expect(s.pantry.papaya).toBe(UNLOCK_DISHES)
    expect(s.pantry.chili).toBe(pantryCap(s))
  })

  it('stocks nothing on later levels', () => {
    const s = createInitialState(0)
    const pork = s.pantry.pork
    s.cash = D(5)
    expect(buyStationLevel(s, 'moo-ping')).toBe(true)
    expect(s.pantry.pork).toBe(pork)
  })

  it('refuses a chef for a locked station', () => {
    const s = createInitialState(0)
    s.cash = D(1e9)
    expect(hireChef(s, 'pad-thai')).toBe(false)
    expect(s.cash.toNumber()).toBe(1e9)
  })

  it('hires a chef once', () => {
    const s = createInitialState(0)
    s.cash = D(1e9)
    expect(hireChef(s, 'moo-ping')).toBe(true)
    expect(hireChef(s, 'moo-ping')).toBe(false)
  })

  it('hires the waiter and manager only once', () => {
    const s = createInitialState(0)
    s.cash = D(1e9)
    expect(hireWaiter(s)).toBe(true)
    expect(hireWaiter(s)).toBe(false)
    expect(hireManager(s)).toBe(true)
    expect(hireManager(s)).toBe(false)
  })

  it('stops decor at the last tier', () => {
    const s = createInitialState(0)
    s.cash = D(1e12)
    s.upgrades.seats = 3
    expect(buyUpgrade(s, 'seats')).toBe(false)
    s.upgrades.seats = 2
    expect(buyUpgrade(s, 'seats')).toBe(true)
    expect(s.upgrades.seats).toBe(3)
  })

  it('buys the new shade decor one tier at a time', () => {
    const s = createInitialState(0)
    s.cash = D(150)
    expect(buyUpgrade(s, 'shade')).toBe(true)
    expect(s.upgrades.shade).toBe(1)
    expect(s.cash.toNumber()).toBe(0)
  })
})
