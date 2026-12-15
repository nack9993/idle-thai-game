import { describe, expect, it } from 'vitest'
import { BOOST_IDS, boostCashAmount, claimVisitor, dismissVisitor, engageVisitor, spawnVisitor } from '../../src/core/boosts'
import { BOOST_SEC, FIRST_VISITOR_SEC, STATION_BY_ID, STEP_SEC, VISITOR_MAX_SEC, VISITOR_MIN_SEC, VISITOR_STAY_SEC } from '../../src/core/data'
import { globalMultiplier, profitPerDish } from '../../src/core/economy'
import { steadyIncomePerSec } from '../../src/core/economy'
import { CASH_BOOST_SEC, MARKET_SHARE } from '../../src/core/data'
import { createInitialState } from '../../src/core/state'
import { tick } from '../../src/core/tick'
import type { GameEvent, GameState } from '../../src/core/types'

function run(s: GameState, seconds: number): GameEvent[] {
  const events: GameEvent[] = []
  const steps = Math.round(seconds / STEP_SEC)
  for (let i = 0; i < steps; i++) events.push(...tick(s, STEP_SEC))
  return events
}

function unlocked(): GameState {
  const s = createInitialState(0, 7)
  s.stations['som-tam'].level = 1
  return s
}

describe('visitor scheduling', () => {
  it('no visitor while som-tam is locked', () => {
    const s = createInitialState(0, 7)
    const events = run(s, 1000)
    expect(s.visitor).toBeNull()
    expect(events.some((e) => e.type === 'visitorArrived')).toBe(false)
  })

  it('first visitor arrives after FIRST_VISITOR_SEC', () => {
    const s = unlocked()
    run(s, FIRST_VISITOR_SEC - 1)
    expect(s.visitor).toBeNull()
    const events = run(s, 2)
    expect(s.visitor).not.toBeNull()
    expect(BOOST_IDS).toContain(s.visitor!.boost)
    expect(s.visitor!.remainingSec).toBeGreaterThan(VISITOR_STAY_SEC - 2)
    expect(s.visitor!.remainingSec).toBeLessThanOrEqual(VISITOR_STAY_SEC)
    expect(s.visitor!.engaged).toBe(false)
    expect(events).toContainEqual({ type: 'visitorArrived', boost: s.visitor!.boost })
  })

  it('visitor leaves after VISITOR_STAY_SEC and the next is scheduled', () => {
    const s = unlocked()
    spawnVisitor(s)
    const events = run(s, VISITOR_STAY_SEC + 0.1)
    expect(s.visitor).toBeNull()
    expect(events).toContainEqual({ type: 'visitorLeft' })
    expect(s.visitorTimerSec).toBeGreaterThanOrEqual(VISITOR_MIN_SEC - 1)
    expect(s.visitorTimerSec).toBeLessThanOrEqual(VISITOR_MAX_SEC)
  })

  it('an engaged visitor stays', () => {
    const s = unlocked()
    spawnVisitor(s)
    s.visitor!.engaged = true
    run(s, 60)
    expect(s.visitor).not.toBeNull()
  })

  it('timed boosts count down and end', () => {
    const s = unlocked()
    s.boosts.income = 1
    const events = run(s, 1.1)
    expect(s.boosts.income).toBeUndefined()
    expect(events.filter((e) => e.type === 'boostEnded')).toEqual([{ type: 'boostEnded', boost: 'income' }])
  })

  it('visitors never touch rngSeed', () => {
    const a = unlocked()
    const b = unlocked()
    b.visitorTimerSec = 0
    run(a, 600)
    run(b, 600)
    expect(b.rngSeed).toBe(a.rngSeed)
    expect(b.queue.map((c) => c.stationId)).toEqual(a.queue.map((c) => c.stationId))
  })

  it('spawnVisitor sets the given boost and refuses a second visitor', () => {
    const s = unlocked()
    expect(spawnVisitor(s, 'cash')).toEqual([{ type: 'visitorArrived', boost: 'cash' }])
    expect(s.visitor?.boost).toBe('cash')
    expect(spawnVisitor(s, 'income')).toEqual([])
    expect(s.visitor?.boost).toBe('cash')
  })
})

describe('claiming', () => {
  it('claim income sets BOOST_SEC and schedules the next visitor', () => {
    const s = unlocked()
    spawnVisitor(s, 'income')
    expect(claimVisitor(s)).toEqual([{ type: 'boostClaimed', boost: 'income', cash: null }])
    expect(s.boosts.income).toBe(BOOST_SEC)
    expect(s.visitor).toBeNull()
    expect(s.visitorTimerSec).toBeGreaterThanOrEqual(VISITOR_MIN_SEC)
    expect(s.visitorTimerSec).toBeLessThanOrEqual(VISITOR_MAX_SEC)
  })

  it('claiming the same kind again resets the timer instead of adding', () => {
    const s = unlocked()
    spawnVisitor(s, 'rush')
    claimVisitor(s)
    run(s, 10)
    spawnVisitor(s, 'rush')
    claimVisitor(s)
    expect(s.boosts.rush).toBe(BOOST_SEC)
  })

  it('claim cash pays boostCashAmount into cash, lifetimeEarned and runEarned', () => {
    const s = unlocked()
    spawnVisitor(s, 'cash')
    const amount = boostCashAmount(s)
    const events = claimVisitor(s)
    expect(events).toHaveLength(1)
    const e = events[0]
    expect(e.type === 'boostClaimed' && e.cash?.eq(amount)).toBe(true)
    expect(s.cash.eq(amount)).toBe(true)
    expect(s.lifetimeEarned.eq(amount)).toBe(true)
    expect(s.runEarned.eq(amount)).toBe(true)
    expect(s.boosts).toEqual({})
  })

  it('boostCashAmount pays at least the floor with no income', () => {
    const s = unlocked()
    const floor = profitPerDish(STATION_BY_ID['som-tam'], 1).mul(globalMultiplier(s)).mul(10)
    expect(boostCashAmount(s).gte(floor)).toBe(true)
  })

  it('cash boost pays 5 min of income at market prices', () => {
    const s = unlocked()
    s.stations['som-tam'].level = 20
    const expected = steadyIncomePerSec(s, false).mul(CASH_BOOST_SEC).mul(1 - MARKET_SHARE)
    expect(boostCashAmount(s).toNumber()).toBeCloseTo(expected.toNumber(), 6)
  })

  it('claim still works after an engaged visitor waited 60 s', () => {
    const s = unlocked()
    spawnVisitor(s, 'speed')
    expect(engageVisitor(s)).toBe(true)
    run(s, 60)
    expect(claimVisitor(s)).toEqual([{ type: 'boostClaimed', boost: 'speed', cash: null }])
    expect(s.boosts.speed).toBe(BOOST_SEC)
  })

  it('engageVisitor is false with nobody there', () => {
    expect(engageVisitor(unlocked())).toBe(false)
  })

  it('claimVisitor with no visitor returns [] and changes nothing', () => {
    const s = unlocked()
    const before = JSON.stringify(s)
    expect(claimVisitor(s)).toEqual([])
    expect(JSON.stringify(s)).toBe(before)
  })

  it('dismissVisitor sends them off and schedules the next', () => {
    const s = unlocked()
    spawnVisitor(s, 'income')
    expect(dismissVisitor(s)).toEqual([{ type: 'visitorLeft' }])
    expect(s.visitor).toBeNull()
    expect(s.boosts).toEqual({})
    expect(s.visitorTimerSec).toBeGreaterThanOrEqual(VISITOR_MIN_SEC)
    expect(dismissVisitor(s)).toEqual([])
  })
})
