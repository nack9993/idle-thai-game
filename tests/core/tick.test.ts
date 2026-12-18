import { describe, expect, it } from 'vitest'
import { hireChef, hireWaiter, plant, startPen, tapCustomer, tapStation } from '../../src/core/actions'
import { BASE_PANTRY_CAP, BASE_PATIENCE_SEC as PATIENCE_SEC, CROPS, STEP_SEC, WALK_IN_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { isArchetypeId } from '../../src/core/customers'
import { createInitialState } from '../../src/core/state'
import { tick } from '../../src/core/tick'
import { emptyPantry, stock } from './stock'
import type { GameState } from '../../src/core/types'

function run(s: GameState, seconds: number) {
  const steps = Math.round(seconds / STEP_SEC)
  for (let i = 0; i < steps; i++) tick(s, STEP_SEC)
}

describe('tick', () => {
  it('advances the world clock by dt', () => {
    const s = createInitialState(0)
    run(s, 3)
    expect(s.worldTimeSec).toBeCloseTo(3)
  })

  it('spawns a moo-ping customer after one spawn interval', () => {
    const s = createInitialState(0)
    const events = tick(s, 3)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({ type: 'customerArrived', customer: { stationId: 'moo-ping' } })
    expect(s.queue).toHaveLength(1)
  })

  it('cooks on tap, readies after cook time, and pays on the second tap', () => {
    const s = stock(createInitialState(0))
    tick(s, 3)
    tick(s, WALK_IN_SEC)
    const id = s.queue[0].id
    expect(tapStation(s, 'moo-ping')).toEqual([{ type: 'cookStarted', stationId: 'moo-ping', customerId: id }])
    expect(tick(s, 2)).toContainEqual({ type: 'dishReady', stationId: 'moo-ping', customerId: id })
    // A character's first serve also brings a customerMet event.
    const served = tapStation(s, 'moo-ping').filter((e) => e.type === 'served')
    expect(served).toHaveLength(1)
    expect(served[0]).toMatchObject({ type: 'served', customerId: id })
    expect(served[0].type === 'served' && served[0].amount.toNumber()).toBe(1)
    expect(s.cash.toNumber()).toBe(1)
    expect(s.runEarned.toNumber()).toBe(1)
    expect(s.lifetimeEarned.toNumber()).toBe(1)
    expect(s.queue.some((c) => c.id === id)).toBe(false)
  })

  it('cannot take an order until the customer has walked up to the cart', () => {
    const s = createInitialState(0)
    tick(s, 3)
    expect(s.queue[0].walkInSec).toBeCloseTo(WALK_IN_SEC)
    expect(tapStation(s, 'moo-ping')).toEqual([])
    tick(s, WALK_IN_SEC - 0.1)
    expect(tapStation(s, 'moo-ping')).toEqual([])
    tick(s, 0.1)
    expect(tapStation(s, 'moo-ping')[0]).toMatchObject({ type: 'cookStarted' })
  })

  it('counts walk-in time from when they arrived within a long tick', () => {
    const s = createInitialState(0)
    tick(s, 4) // arrived 1 s ago
    expect(s.queue[0].walkInSec).toBeCloseTo(WALK_IN_SEC - 1)
  })

  it('does not drain patience while walking in', () => {
    const s = createInitialState(0)
    tick(s, 3)
    s.spawnTimerSec = -1e9
    tick(s, WALK_IN_SEC)
    expect(s.queue[0].waitedSec).toBe(0)
  })

  it('a chef waits for the customer to arrive before cooking', () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    hireChef(s, 'moo-ping')
    expect(tick(s, 3).some((e) => e.type === 'cookStarted')).toBe(false)
    expect(tick(s, WALK_IN_SEC).some((e) => e.type === 'cookStarted')).toBe(true)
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
    s.upgrades.seats = 3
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

describe('tapCustomer', () => {
  /** Two customers at the cart, both after the same dish. */
  function pair() {
    const s = createInitialState(0)
    run(s, 3)
    while (s.queue.length < 2) tick(s, STEP_SEC)
    s.spawnTimerSec = -1e9
    run(s, WALK_IN_SEC)
    return { s, first: s.queue[0].id, second: s.queue[1].id }
  }

  it('cooks for the customer tapped, even behind another, then serves them', () => {
    const { s, second } = pair()
    expect(tapCustomer(s, second)).toEqual([{ type: 'cookStarted', stationId: 'moo-ping', customerId: second }])
    run(s, 2)
    expect(tapCustomer(s, second)[0]).toMatchObject({ type: 'served', customerId: second })
    expect(s.queue.some((c) => c.id === second)).toBe(false)
  })

  it("leaves another customer's dish alone", () => {
    const { s, first, second } = pair()
    tapCustomer(s, first)
    expect(tapCustomer(s, second)).toEqual([])
    run(s, 2)
    expect(tapCustomer(s, second)).toEqual([])
    expect(s.stations['moo-ping'].readyFor).toBe(first)
  })

  it('does nothing while they walk up, or once they are gone', () => {
    const s = createInitialState(0)
    tick(s, 3)
    expect(tapCustomer(s, s.queue[0].id)).toEqual([])
    expect(tapCustomer(s, 9999)).toEqual([])
  })
})

describe('patience', () => {
  it('walks out unpaid once patience runs out, freeing the seat', () => {
    const s = createInitialState(0)
    tick(s, 3)
    const id = s.queue[0].id
    const cash = s.cash
    s.spawnTimerSec = -1e9 // no new arrivals
    s.queue[0].walkInSec = 0
    s.queue[0].waitedSec = PATIENCE_SEC - 0.05
    const events = tick(s, 0.1)
    expect(events).toContainEqual({ type: 'customerLeft', customerId: id })
    expect(s.queue).toHaveLength(0)
    expect(s.cash.eq(cash)).toBe(true)
  })

  it('gives shade decor customers more patience', () => {
    const s = createInitialState(0)
    tick(s, 3)
    s.spawnTimerSec = -1e9
    s.upgrades.shade = 1
    s.queue[0].waitedSec = PATIENCE_SEC + 10
    tick(s, 0.1)
    expect(s.queue).toHaveLength(1)
  })

  it('stops draining while their dish is cooking or waiting to be served', () => {
    const s = createInitialState(0)
    tick(s, 3)
    s.spawnTimerSec = -1e9
    tick(s, WALK_IN_SEC)
    s.queue[0].waitedSec = PATIENCE_SEC - 1
    tapStation(s, 'moo-ping')
    run(s, 30) // cooks in 2 s, then sits ready unserved
    expect(s.queue).toHaveLength(1)
    expect(s.queue[0].waitedSec).toBeCloseTo(PATIENCE_SEC - 1)
    expect(tapStation(s, 'moo-ping')[0]).toMatchObject({ type: 'served' })
  })

  it('keeps a full chef-and-waiter shop serving everyone in time', () => {
    const s = createInitialState(0)
    s.cash = D(1000)
    hireChef(s, 'moo-ping')
    hireWaiter(s)
    const left: unknown[] = []
    const steps = Math.round(300 / STEP_SEC)
    for (let i = 0; i < steps; i++) left.push(...tick(s, STEP_SEC).filter((e) => e.type === 'customerLeft'))
    expect(left).toHaveLength(0)
  })
})

describe('customer identity', () => {
  function spawnRun(seed: number) {
    const s = createInitialState(0, seed)
    for (const id of ['som-tam', 'pad-thai', 'kuay-tiew'] as const) s.stations[id].level = 1
    s.upgrades.seats = 3
    const arrivals = []
    for (let i = 0; i < 300; i++) for (const e of tick(s, STEP_SEC)) if (e.type === 'customerArrived') arrivals.push(e.customer)
    return { s, arrivals }
  }

  it('gives every arrival an archetype and appearance seed', () => {
    for (const c of spawnRun(7).arrivals) {
      expect(isArchetypeId(c.archetype)).toBe(true)
      expect(Number.isInteger(c.appearanceSeed)).toBe(true)
    }
  })

  it('repeats the same customers for the same seed', () => {
    expect(spawnRun(7).arrivals).toEqual(spawnRun(7).arrivals)
  })

  // Recorded before archetypes existed: picking who a customer is must not shift
  // which dish they order, or balance and the sim would change.
  it('leaves the order sequence and main seed as they were before archetypes', () => {
    const { s, arrivals } = spawnRun(7)
    expect(arrivals.map((c) => c.stationId)).toEqual([
      'moo-ping', 'moo-ping', 'kuay-tiew', 'pad-thai', 'pad-thai', 'som-tam', 'som-tam', 'moo-ping', 'pad-thai', 'pad-thai',
    ])
    expect(s.rngSeed).toBe(1135788953)
  })
})

describe('ingredients and the market', () => {
  function cookAndServe(s: GameState) {
    tick(s, 3)
    tick(s, WALK_IN_SEC)
    tapStation(s, 'moo-ping')
    tick(s, 2)
    return tapStation(s, 'moo-ping')[0]
  }

  it('pays 70% at zero cash with an empty pantry', () => {
    const s = emptyPantry(createInitialState(0))
    const e = cookAndServe(s)
    expect(e.type === 'served' && e.amount.toNumber()).toBeCloseTo(0.7)
    expect(e.type === 'served' && e.marketCost.toNumber()).toBeCloseTo(0.3)
    expect(s.cash.toNumber()).toBeCloseTo(0.7)
  })

  it('pays 100% when the pantry covers the recipe and uses it up', () => {
    const s = createInitialState(0)
    s.pantry.pork = 1
    const e = cookAndServe(s)
    expect(e.type === 'served' && e.amount.toNumber()).toBe(1)
    expect(e.type === 'served' && e.marketCost.toNumber()).toBe(0)
    expect(s.pantry.pork).toBe(0)
  })

  it('pays partially for a partly covered recipe', () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    s.pantry.flour = 1
    const e = cookAndServe(s)
    const factor = 1 - 0.3 * (2 / 3)
    expect(e.type === 'served').toBe(true)
    if (e.type !== 'served') return
    expect(e.amount.div(e.amount.add(e.marketCost)).toNumber()).toBeCloseTo(factor)
  })

  it('draws at cook start, not at serve', () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    s.pantry.flour = 1
    tick(s, 3)
    tick(s, WALK_IN_SEC)
    tapStation(s, 'moo-ping')
    expect(s.pantry.flour).toBe(0)
    expect(s.stations['moo-ping'].cooking?.marketUnits).toBe(2)
    tick(s, 2)
    expect(s.stations['moo-ping'].readyMarketUnits).toBe(2)
  })

  it('chef auto-cook draws the same way', () => {
    const s = createInitialState(0)
    s.cash = D(1000)
    hireChef(s, 'moo-ping')
    s.pantry.pork = 1
    for (let i = 0; i < 100 && s.pantry.pork > 0; i++) tick(s, STEP_SEC)
    expect(s.pantry.pork).toBe(0)
  })

  it('farmhand harvests and replants ripe plots and restarts ready pens', () => {
    const s = createInitialState(0)
    s.farm.hasFarmhand = true
    s.stations['som-tam'].level = 1 // som-tam uses chili; moo-ping uses pork
    plant(s, 0, 'chili')
    run(s, CROPS.chili.growSec + 1)
    expect(s.pantry.chili).toBe(CROPS.chili.yield)
    expect(s.farm.plots[0].crop).toBe('chili')
    expect(s.farm.plots[0].plantedAtSec).toBeCloseTo(CROPS.chili.growSec, 0)
    const start = s.worldTimeSec
    startPen(s, 'pork')
    run(s, CROPS.pork.growSec + 1)
    expect(s.pantry.pork).toBe(CROPS.pork.yield)
    expect(s.farm.pens.pork.startedAtSec).toBeCloseTo(start + CROPS.pork.growSec, 0)
  })

  it('farmhand leaves a plot empty when no open dish uses its crop', () => {
    const s = createInitialState(0) // soi with only moo-ping open: pork is used, rice and shrimp are not
    s.farm.hasFarmhand = true
    // Sown before they locked (e.g. at the last location): the player can't start them here.
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    s.farm.pens.shrimp.startedAtSec = 0
    run(s, Math.max(CROPS.rice.growSec, CROPS.shrimp.growSec) + 1)
    expect(s.pantry.rice).toBe(CROPS.rice.yield)
    expect(s.farm.plots[0].crop).toBeNull()
    expect(s.pantry.shrimp).toBe(CROPS.shrimp.yield)
    expect(s.farm.pens.shrimp.startedAtSec).toBeNull()
  })

  it('farmhand skips a plot whose ingredient is at the pantry cap', () => {
    const s = createInitialState(0)
    s.farm.hasFarmhand = true
    s.pantry.rice = BASE_PANTRY_CAP
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    run(s, CROPS.rice.growSec + 1)
    expect(s.pantry.rice).toBe(BASE_PANTRY_CAP)
    expect(s.farm.plots[0].plantedAtSec).toBe(0)
    expect(s.farm.plots[0].crop).toBe('rice')
  })
})
