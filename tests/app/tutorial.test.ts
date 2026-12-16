import { describe, expect, it } from 'vitest'
import { advance, beforeFirstSale, parseProgress, STEPS, TUTORIAL_DONE, viewFor } from '../../src/app/tutorial'
import { LOCATIONS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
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

  it('walks level → chef → unlock → done', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    let p = advance(0, s)
    s.stations['moo-ping'].level = 2
    p = advance(p, s)
    expect(STEPS[p].id).toBe('chef')
    s.stations['moo-ping'].hasChef = true
    p = advance(p, s)
    expect(STEPS[p].id).toBe('unlock')
    s.stations['som-tam'].level = 1
    p = advance(p, s)
    expect(STEPS[p].id).toBe('farm')
    expect(viewFor(p, s, false)).toMatchObject({ kind: 'point', step: { targets: [{ dom: 'tab-farm' }] } })
    s.farm.plots[0].crop = 'rice'
    expect(advance(p, s)).toBe(TUTORIAL_DONE)
  })

  it('leads through the manage button, then its inner tab, to the buy button', () => {
    expect(STEPS[idx('level')].targets).toEqual([{ dom: 'buy-moo-ping' }, { dom: 'tab-shop' }, { dom: 'tab-manage' }])
    expect(STEPS[idx('chef')].targets).toEqual([{ dom: 'hire-chef-moo-ping' }, { dom: 'tab-staff' }, { dom: 'tab-manage' }])
  })

  it('farm step is done once any plot is planted', () => {
    const s = fresh()
    expect(STEPS[idx('farm')].done(s)).toBe(false)
    s.farm.plots[0].crop = 'rice'
    expect(STEPS[idx('farm')].done(s)).toBe(true)
  })

  it('farm step is also done by feeding a pen, but not by holding stock (a new game starts with some)', () => {
    const a = fresh()
    a.farm.pens.pork.startedAtSec = 1
    expect(STEPS[idx('farm')].done(a)).toBe(true)
    const b = fresh()
    b.pantry.pork = 40
    expect(STEPS[idx('farm')].done(b)).toBe(false)
  })

  it('a save at the old finished value still shows the farm step', () => {
    expect(parseProgress('5', false)).toBe(idx('farm'))
    expect(advance(5, fresh())).toBe(idx('farm'))
  })

  it('skips steps the player finished early', () => {
    const s = fresh()
    s.lifetimeEarned = D(1)
    s.stations['moo-ping'].hasChef = true
    s.stations['moo-ping'].level = 2
    expect(STEPS[advance(idx('level'), s)].id).toBe('unlock')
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

  it('reads a stored step and treats junk as done', () => {
    expect(parseProgress('2', false)).toBe(2)
    expect(parseProgress('99', false)).toBe(TUTORIAL_DONE)
    expect(parseProgress('x', true)).toBe(TUTORIAL_DONE)
  })
})
