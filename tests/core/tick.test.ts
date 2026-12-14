import { describe, expect, it } from 'vitest'
import { hireChef, hireWaiter, tapStation } from '../../src/core/actions'
import { STEP_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { createInitialState } from '../../src/core/state'
import { tick } from '../../src/core/tick'
import type { GameState } from '../../src/core/types'

function run(s: GameState, seconds: number) {
  const steps = Math.round(seconds / STEP_SEC)
  for (let i = 0; i < steps; i++) tick(s, STEP_SEC)
}

describe('tick', () => {
  it('spawns a moo-ping customer after one spawn interval', () => {
    const s = createInitialState(0)
    const events = tick(s, 3)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'customerArrived', customer: { stationId: 'moo-ping' } })
    expect(s.queue).toHaveLength(1)
  })

  it('cooks on tap, readies after cook time, and pays on the second tap', () => {
    const s = createInitialState(0)
    tick(s, 3)
    const id = s.queue[0].id
    expect(tapStation(s, 'moo-ping')).toEqual([{ type: 'cookStarted', stationId: 'moo-ping', customerId: id }])
    expect(tick(s, 2)).toEqual([{ type: 'dishReady', stationId: 'moo-ping', customerId: id }])
    const served = tapStation(s, 'moo-ping')
    expect(served).toHaveLength(1)
    expect(served[0]).toMatchObject({ type: 'served', customerId: id })
    expect(served[0].type === 'served' && served[0].amount.toNumber()).toBe(1)
    expect(s.cash.toNumber()).toBe(1)
    expect(s.runEarned.toNumber()).toBe(1)
    expect(s.lifetimeEarned.toNumber()).toBe(1)
    expect(s.queue).toHaveLength(0)
  })

  it('never queues more customers than seats', () => {
    const s = createInitialState(0)
    run(s, 30)
    expect(s.queue).toHaveLength(3)
  })

  it('earns with no taps once a chef and waiter are hired', () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    hireChef(s, 'moo-ping')
    hireWaiter(s)
    s.cash = D(0)
    run(s, 60)
    expect(s.cash.gt(0)).toBe(true)
  })

  it('is deterministic for the same seed and inputs', () => {
    const a = createInitialState(0, 7)
    const b = createInitialState(0, 7)
    for (const s of [a, b]) {
      s.cash = D(1e6)
      s.stations['som-tam'].level = 1
      hireChef(s, 'moo-ping')
      hireChef(s, 'som-tam')
      hireWaiter(s)
      run(s, 120)
    }
    expect(a.cash.eq(b.cash)).toBe(true)
    expect({ ...a, cash: 0, runEarned: 0, lifetimeEarned: 0 }).toEqual({ ...b, cash: 0, runEarned: 0, lifetimeEarned: 0 })
  })

  it('picks among all unlocked stations', () => {
    const s = createInitialState(0, 3)
    s.stations['som-tam'].level = 1
    s.upgrades.seats = 7
    run(s, 30)
    const ids = new Set(s.queue.map((c) => c.stationId))
    expect(ids.has('moo-ping') && ids.has('som-tam')).toBe(true)
  })
})

describe('tapStation', () => {
  it('does nothing on a locked station', () => {
    const s = createInitialState(0)
    tick(s, 3)
    expect(tapStation(s, 'pad-thai')).toEqual([])
  })

  it('does nothing when no matching customer waits', () => {
    const s = createInitialState(0)
    expect(tapStation(s, 'moo-ping')).toEqual([])
  })
})
