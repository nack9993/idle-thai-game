import { describe, expect, it } from 'vitest'
import { BOOST_IDS, spawnVisitor } from '../../src/core/boosts'
import { FIRST_VISITOR_SEC, STEP_SEC, VISITOR_MAX_SEC, VISITOR_MIN_SEC, VISITOR_STAY_SEC } from '../../src/core/data'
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
