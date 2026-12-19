import { describe, expect, it } from 'vitest'
import { advance, beforeFirstSale, leavesFarm, parseProgress, serializeProgress, STEPS, TUTORIAL_DONE, viewFor } from '../../src/app/tutorial'
import { CROPS, LOCATIONS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { buyAnimal, buyPlant } from '../../src/core/actions'
import { harvest } from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'

const idx = (id: string) => STEPS.findIndex((s) => s.id === id)
const fresh = () => createInitialState(0)

describe('tutorial steps', () => {
  it('starts by pointing at the first dish', () => {
    const s = fresh()
    expect(advance(0, s)).toBe(0)
    expect(viewFor(0, s, false)).toMatchObject({ kind: 'point', step: { id: 'cook' } })
  })

  it('waits while cooking, then points to serve', () => {
    const s = fresh()
    s.stations['moo-ping'].cooking = { customerId: 1, remainingSec: 1, marketUnits: 0 }
    const p = advance(0, s)
    expect(STEPS[p].id).toBe('serve')
    expect(viewFor(p, s, false)?.kind).toBe('wait')
    s.stations['moo-ping'].cooking = null
    s.stations['moo-ping'].readyFor = 1
    expect(viewFor(p, s, false)?.kind).toBe('point')
  })

  it('shows the cash still needed before a purchase step', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    s.cash = D(2)
    const p = advance(0, s)
    expect(STEPS[p].id).toBe('level')
    const v = viewFor(p, s, false)
    expect(v?.kind).toBe('goal')
    if (v?.kind === 'goal') expect(v.need.toNumber()).toBeCloseTo(3)
    s.cash = D(5)
    expect(viewFor(p, s, false)?.kind).toBe('point')
  })

  it('walks level → feed the pigs → pantry → chef → unlock → sow', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    let p = advance(0, s)
    s.stations['moo-ping'].level = 2
    p = advance(p, s)
    expect(STEPS[p].id).toBe('farm')
    expect(viewFor(p, s, false)).toMatchObject({ kind: 'point', step: { targets: [{ farm: 'pen' }, { dom: 'tab-farm' }] } })
    s.cash = D(1000)
    expect(buyAnimal(s, 'pork')).toBe(true)
    p = advance(p, s)
    expect(STEPS[p].id).toBe('pantry')
    expect(viewFor(p, s, false)).toMatchObject({ kind: 'point', step: { targets: [{ dom: 'stock-pork' }, { dom: 'tab-pantry' }] } })
    p = advance(p + 1, s)
    expect(STEPS[p].id).toBe('chef')
    s.stations['moo-ping'].hasChef = true
    p = advance(p, s)
    expect(STEPS[p].id).toBe('unlock')
    s.stations['som-tam'].level = 1
    p = advance(p, s)
    expect(STEPS[p].id).toBe('sow')
    expect(buyPlant(s, 0, 'papaya')).toBe(true)
  })

  it('leads back to the shop from the farm when the step needs it', () => {
    const s = fresh()
    expect(leavesFarm(viewFor(idx('chef'), s, false))).toBe(true)
    // Saving up for the dish goes on by itself once there is a chef, so the player may stay.
    expect(leavesFarm(viewFor(idx('unlock'), s, false))).toBe(false)
    s.cash = D(1000)
    expect(leavesFarm(viewFor(idx('unlock'), s, false))).toBe(true)
    for (const id of ['farm', 'sow']) expect(leavesFarm(viewFor(idx(id), s, false))).toBe(false)
    expect(leavesFarm(null)).toBe(false)
  })

  it('leads through the manage button, then its inner tab, to the buy button', () => {
    expect(STEPS[idx('level')].targets).toEqual([{ dom: 'buy-moo-ping' }, { dom: 'tab-shop' }, { dom: 'tab-manage' }])
    expect(STEPS[idx('chef')].targets).toEqual([{ dom: 'hire-chef-moo-ping' }, { dom: 'tab-staff' }, { dom: 'tab-manage' }])
  })

  it('points at the seeds once the tray is open, and at an empty plot before', () => {
    expect(STEPS[idx('sow')].targets).toEqual([{ dom: 'seed-open' }, { farm: 'empty-plot' }, { dom: 'tab-farm' }])
  })

  it('walks sow → wait → harvest → done on the farm', () => {
    const s = fresh()
    let p = advance(idx('sow'), s)
    expect(STEPS[p].id).toBe('sow')
    expect(viewFor(p, s, false)?.kind).toBe('point')
    s.farm.plots[0] = { crop: 'papaya', level: 1, startedAtSec: s.worldTimeSec }
    p = advance(p, s)
    expect(STEPS[p].id).toBe('harvest')
    s.worldTimeSec += 2.5
    expect(viewFor(p, s, false)).toMatchObject({ kind: 'wait', sec: CROPS.papaya.growSec - 2 })
    s.worldTimeSec += CROPS.papaya.growSec
    expect(viewFor(p, s, false)).toMatchObject({ kind: 'point', step: { id: 'harvest' } })
    harvest(s, 0)
    expect(advance(p, s)).toBe(TUTORIAL_DONE)
  })

  it('counts down to the plot that ripens first', () => {
    const s = fresh()
    s.farm.plots[0] = { crop: 'papaya', level: 1, startedAtSec: s.worldTimeSec }
    s.farm.plots[1] = { crop: 'chili', level: 1, startedAtSec: s.worldTimeSec }
    expect(viewFor(idx('harvest'), s, false)).toMatchObject({ kind: 'wait', sec: CROPS.chili.growSec })
  })

  it('skips the sow step when something is already planted', () => {
    const s = fresh()
    s.farm.plots[0] = { crop: 'papaya', level: 1, startedAtSec: s.worldTimeSec }
    expect(advance(idx('sow'), s)).toBe(idx('harvest'))
  })

  it('does not skip sow when opening som-tam stocked papaya and chili', () => {
    const s = fresh()
    s.pantry.papaya = 10
    s.pantry.chili = 10
    expect(advance(idx('sow'), s)).toBe(idx('sow'))
  })

  it('shows the sow step again when there is nothing left to harvest', () => {
    expect(viewFor(idx('harvest'), fresh(), false)).toMatchObject({ kind: 'point', step: { id: 'sow' } })
  })

  it('farm step is done by feeding a pen, but not by holding stock (a new game starts with some)', () => {
    const a = fresh()
    a.farm.pens.pork = { level: 1, startedAtSec: 1 }
    expect(STEPS[idx('farm')].done(a)).toBe(true)
    const b = fresh()
    b.pantry.pork = 40
    expect(STEPS[idx('farm')].done(b)).toBe(false)
  })

  it('a save at the finished value from before the farm existed still shows the farm step', () => {
    expect(parseProgress('5', false)).toBe(idx('farm'))
  })

  it('a save numbered at the chef or unlock step, from when the farm came last, still shows the farm step', () => {
    expect(parseProgress('3', false)).toBe(idx('farm'))
    expect(parseProgress('4', false)).toBe(idx('farm'))
  })

  it('skips steps the player finished early', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    s.stations['moo-ping'].hasChef = true
    s.stations['moo-ping'].level = 2
    expect(STEPS[advance(idx('level'), s)].id).toBe('farm')
    expect(STEPS[advance(idx('chef'), s)].id).toBe('unlock')
  })

  it('never skips the pantry step by itself: only opening the pantry ends it', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    s.stations['moo-ping'].hasChef = true
    s.stations['moo-ping'].level = 2
    s.stations['som-tam'].level = 1
    s.farm.pens.pork = { level: 1, startedAtSec: 0 }
    s.pantry.pork = 0
    s.pantry.papaya = 10
    expect(advance(0, s)).toBe(idx('pantry'))
  })

  it('never goes back once past a step', () => {
    const s = fresh()
    expect(advance(idx('unlock'), s)).toBe(idx('unlock'))
  })
})

describe('move hint', () => {
  const rich = () => {
    const s = fresh()
    s.cash = D(LOCATIONS[1].leaseCost)
    s.runEarned = D(LOCATIONS[1].leaseCost)
    return s
  }

  it('shows once the first move is affordable, after the tutorial', () => {
    expect(viewFor(TUTORIAL_DONE, fresh(), false)).toBeNull()
    expect(viewFor(TUTORIAL_DONE, rich(), false)).toEqual({ kind: 'move' })
    expect(viewFor(TUTORIAL_DONE, rich(), true)).toBeNull()
  })
})

describe('parseProgress', () => {
  it('starts only a new game', () => {
    expect(parseProgress(null, true)).toBe(0)
    expect(parseProgress(null, false)).toBe(TUTORIAL_DONE)
  })

  it('still starts when the app was closed before the first sale', () => {
    const s = fresh()
    s.shopName = 'ร้านใหม่'
    expect(parseProgress(null, beforeFirstSale(s))).toBe(0)
    s.lifetimeEarned = D(1)
    expect(parseProgress(null, beforeFirstSale(s))).toBe(TUTORIAL_DONE)
  })

  it('keeps a save finished before the sow and harvest steps finished', () => {
    expect(parseProgress('6', false)).toBe(TUTORIAL_DONE)
  })

  it('reads back every value it writes', () => {
    for (let p = 0; p <= TUTORIAL_DONE; p++) expect(parseProgress(serializeProgress(p), false)).toBe(p)
  })

  it('reads a stored step and treats junk as done', () => {
    expect(parseProgress('2', false)).toBe(2)
    expect(parseProgress('99', false)).toBe(TUTORIAL_DONE)
    expect(parseProgress('x', true)).toBe(TUTORIAL_DONE)
  })
})
