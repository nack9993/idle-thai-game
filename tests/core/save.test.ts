import { describe, expect, it } from 'vitest'
import { hireChef, hireWaiter } from '../../src/core/actions'
import { initialEventSeed } from '../../src/core/boosts'
import { FIRST_VISITOR_SEC, plotsFor, STEP_SEC } from '../../src/core/data'
import { isArchetypeId } from '../../src/core/customers'
import { D } from '../../src/core/decimal'
import { checksum, deserialize, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import { tick } from '../../src/core/tick'

function midGame() {
  const s = createInitialState(123, 5)
  s.cash = D(1e6)
  s.stations['som-tam'].level = 3
  hireChef(s, 'moo-ping')
  hireWaiter(s)
  for (let i = 0; i < 100; i++) tick(s, STEP_SEC)
  return s
}

describe('save', () => {
  it('round-trips a mid-game state', () => {
    const s = midGame()
    const back = deserialize(serialize(s))!
    expect(back).not.toBeNull()
    expect(back.cash.eq(s.cash)).toBe(true)
    expect(back.runEarned.eq(s.runEarned)).toBe(true)
    expect(back.lifetimeEarned.eq(s.lifetimeEarned)).toBe(true)
    const strip = (x: typeof s) => ({ ...x, cash: 0, runEarned: 0, lifetimeEarned: 0 })
    expect(strip(back)).toEqual(strip(s))
  })

  it('keeps 1e300 cash exactly', () => {
    const s = createInitialState(0)
    s.cash = D('1e300')
    expect(deserialize(serialize(s))!.cash.eq(D('1e300'))).toBe(true)
  })

  it('rejects a tampered payload', () => {
    const raw = serialize(midGame())
    const tampered = raw.replace('"stars":0', '"stars":9')
    expect(tampered).not.toBe(raw)
    expect(deserialize(tampered)).toBeNull()
  })

  it('rejects malformed JSON and unknown versions without throwing', () => {
    expect(deserialize('{')).toBeNull()
    expect(deserialize('null')).toBeNull()
    const obj = JSON.parse(serialize(createInitialState(0)))
    expect(deserialize(JSON.stringify({ ...obj, v: 99 }))).toBeNull()
  })

  it('loads a save from before day/night at day 1', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    delete obj.data.worldTimeSec
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))!.worldTimeSec).toBe(0)
  })

  it('maps a pre-decor save from upgrade levels onto decor tiers', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    obj.data.upgrades = { seats: 7, promo: 4, tips: 20 }
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))!.upgrades).toEqual({ seats: 3, promo: 1, tips: 3, shade: 0 })
  })

  it('rejects decor tiers out of range', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    obj.data.upgrades.shade = 4
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))).toBeNull()
  })

  it('rejects a negative world clock', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    obj.data.worldTimeSec = -5
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))).toBeNull()
  })

  it('keeps queued customers\' archetypes through a round trip', () => {
    const s = midGame()
    expect(s.queue.length).toBeGreaterThan(0)
    expect(deserialize(serialize(s))!.queue).toEqual(s.queue)
  })

  it('gives queued customers from a pre-archetype save an identity', () => {
    const s = midGame()
    const obj = JSON.parse(serialize(s))
    for (const c of obj.data.queue) {
      delete c.archetype
      delete c.appearanceSeed
    }
    obj.sum = checksum(JSON.stringify(obj.data))
    const back = deserialize(JSON.stringify(obj))!
    expect(back).not.toBeNull()
    for (const c of back.queue) {
      expect(isArchetypeId(c.archetype)).toBe(true)
      expect(Number.isInteger(c.appearanceSeed)).toBe(true)
    }
    expect(deserialize(JSON.stringify(obj))!.queue).toEqual(back.queue)
  })

  it('puts customers from a save before the walk-in at the cart', () => {
    const obj = JSON.parse(serialize(midGame()))
    expect(obj.data.queue.length).toBeGreaterThan(0)
    for (const c of obj.data.queue) delete c.walkInSec
    obj.sum = checksum(JSON.stringify(obj.data))
    const back = deserialize(JSON.stringify(obj))!
    expect(back.queue.every((c) => c.walkInSec === 0)).toBe(true)
  })

  it('rejects a queued customer without an id', () => {
    const obj = JSON.parse(serialize(midGame()))
    obj.data.queue = [{ stationId: 'moo-ping', waitedSec: 0 }]
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))).toBeNull()
  })

  it('rejects a payload with a valid checksum but missing fields', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    delete obj.data.stations
    obj.sum = checksum(JSON.stringify(obj.data))
    expect(deserialize(JSON.stringify(obj))).toBeNull()
  })

  it('loads a save from before visitors with defaults', () => {
    const obj = JSON.parse(serialize(createInitialState(0, 9)))
    for (const k of ['visitor', 'visitorTimerSec', 'boosts', 'eventSeed']) delete obj.data[k]
    obj.sum = checksum(JSON.stringify(obj.data))
    const s = deserialize(JSON.stringify(obj))!
    expect(s).not.toBeNull()
    expect(s.visitor).toBeNull()
    expect(s.boosts).toEqual({})
    expect(s.visitorTimerSec).toBe(FIRST_VISITOR_SEC)
    expect(s.eventSeed).toBe(initialEventSeed(9))
  })

  it('round-trips boosts and a visitor, loading the visitor unengaged', () => {
    const s = createInitialState(0)
    s.boosts = { income: 42.5 }
    s.visitor = { boost: 'speed', remainingSec: 7, engaged: true }
    const back = deserialize(serialize(s))!
    expect(back.boosts).toEqual({ income: 42.5 })
    expect(back.visitor).toEqual({ boost: 'speed', remainingSec: 7, engaged: false })
  })

  const tampered = (edit: (d: Record<string, unknown>) => void) => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    edit(obj.data)
    obj.sum = checksum(JSON.stringify(obj.data))
    return deserialize(JSON.stringify(obj))
  }

  it('rejects an unknown visitor boost', () => {
    expect(tampered((d) => (d.visitor = { boost: 'gold', remainingSec: 5, engaged: false }))).toBeNull()
  })

  it('rejects bad boost timers', () => {
    expect(tampered((d) => (d.boosts = { income: -1 }))).toBeNull()
    expect(tampered((d) => (d.boosts = { cash: 5 }))).toBeNull()
    expect(tampered((d) => (d.visitorTimerSec = -3))).toBeNull()
    expect(tampered((d) => (d.eventSeed = 1.5))).toBeNull()
  })

  it('round-trips farm and pantry', () => {
    const s = createInitialState(0)
    s.farm.plots[0] = { crop: 'papaya', level: 3, startedAtSec: 12.5 }
    s.farm.pens.pork = { level: 2, startedAtSec: 30 }
    s.farm.barn = 1
    s.farm.hasFarmhand = true
    s.pantry.pork = 3.5
    s.pantry.tea = 7
    const back = deserialize(serialize(s))!
    expect(back.farm).toEqual(s.farm)
    expect(back.pantry).toEqual(s.pantry)
  })

  it('migrates a pre-farm save mid-cook', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    delete obj.data.farm
    delete obj.data.pantry
    for (const st of Object.values(obj.data.stations) as Record<string, unknown>[]) delete st.readyMarketUnits
    obj.data.stations['moo-ping'].cooking = { customerId: 4, remainingSec: 2.5 }
    obj.sum = checksum(JSON.stringify(obj.data))
    const s = deserialize(JSON.stringify(obj))!
    expect(s).not.toBeNull()
    expect(s.farm).toEqual(createInitialState(0).farm)
    // An old save is past the start: its pantry migrates empty, without starter stock.
    expect(Object.values(s.pantry).every((n) => n === 0)).toBe(true)
    expect(s.stations['moo-ping'].cooking).toEqual({ customerId: 4, remainingSec: 2.5, marketUnits: 0 })
    expect(s.stations['moo-ping'].readyMarketUnits).toBe(0)
  })

  it('fills ingredients and pens added after the save was made', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    obj.data.pantry.pork = 9
    delete obj.data.pantry.tea
    delete obj.data.farm.pens.shrimp
    obj.sum = checksum(JSON.stringify(obj.data))
    const s = deserialize(JSON.stringify(obj))!
    expect(s).not.toBeNull()
    expect(s.pantry.pork).toBe(9)
    expect(s.pantry.tea).toBe(0)
    expect(s.farm.pens.shrimp).toEqual({ level: 0, startedAtSec: 0 })
  })

  it('counts a harvest for saves from before the count only when they hold plants', () => {
    const load = (papaya: number) => {
      const obj = JSON.parse(serialize(createInitialState(0)))
      delete obj.data.farm.plantHarvests
      obj.data.pantry.papaya = papaya
      obj.sum = checksum(JSON.stringify(obj.data))
      return deserialize(JSON.stringify(obj))!
    }
    expect(load(0).farm.plantHarvests).toBe(0)
    expect(load(3).farm.plantHarvests).toBe(1)
  })

  it('migrates the old broad ingredients', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    const d = obj.data
    d.locationIndex = 2 // the shophouse uses basil and shrimp, so the renamed plot and pen stay
    d.pantry = { pork: 3, poultry: 0, seafood: 7, rice: 0, flour: 0, herb: 5, fruit: 9, papaya: 0, tea: 0 }
    d.farm.pens = { pork: { startedAtSec: null }, poultry: { startedAtSec: null }, seafood: { startedAtSec: 12 } }
    d.farm.plots = [{ crop: 'herb', plantedAtSec: 4 }, { crop: 'fruit', plantedAtSec: 4 }]
    obj.sum = checksum(JSON.stringify(d))
    const s = deserialize(JSON.stringify(obj))!
    expect(s).not.toBeNull()
    expect([s.pantry.basil, s.pantry.shrimp, s.pantry.pork]).toEqual([5, 7, 3])
    expect('herb' in s.pantry || 'fruit' in s.pantry || 'seafood' in s.pantry).toBe(false)
    expect(s.farm.pens.shrimp).toEqual({ level: 1, startedAtSec: 12 })
    expect('seafood' in s.farm.pens).toBe(false)
    expect(s.farm.pens.crab).toEqual({ level: 0, startedAtSec: 0 })
    expect(s.farm.plots).toEqual(plotsFor(2).map((id) => (id === 'basil' ? { crop: 'basil', level: 1, startedAtSec: 4 } : { crop: null, level: 0, startedAtSec: 0 })))
  })

  it('turns sown plots and running pens into bought ones, if a dish here uses them', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    const d = obj.data
    d.farm.fertilizer = 2
    d.farm.pens = Object.fromEntries(Object.keys(d.farm.pens).map((a) => [a, { startedAtSec: null }]))
    d.farm.pens.pork = { startedAtSec: 40 }
    d.farm.pens.crab = { startedAtSec: 40 } // no dish at the home alley uses crab
    d.farm.plots = [{ crop: 'papaya', plantedAtSec: 7 }, { crop: 'mango', plantedAtSec: 7 }, { crop: null, plantedAtSec: 0 }]
    obj.sum = checksum(JSON.stringify(d))
    const s = deserialize(JSON.stringify(obj))!
    expect(s).not.toBeNull()
    expect('fertilizer' in s.farm).toBe(false)
    expect(s.farm.pens.pork).toEqual({ level: 1, startedAtSec: 40 })
    expect(s.farm.pens.crab).toEqual({ level: 0, startedAtSec: 0 })
    expect(s.farm.pens.poultry).toEqual({ level: 0, startedAtSec: 0 })
    // One plot per plant of the menu; each kept plant sits in its own.
    expect(s.farm.plots).toEqual(plotsFor(0).map((id) => (id === 'papaya' ? { crop: 'papaya', level: 1, startedAtSec: 7 } : { crop: null, level: 0, startedAtSec: 0 })))
  })

  it('moves plants of a save with bought plots into their own plots, dropping a second of a kind', () => {
    const obj = JSON.parse(serialize(createInitialState(0)))
    const d = obj.data
    d.farm.plots = [
      { crop: 'chili', level: 2, startedAtSec: 5 },
      { crop: 'chili', level: 4, startedAtSec: 5 },
      { crop: null, level: 0, startedAtSec: 0 },
      { crop: 'mango', level: 1, startedAtSec: 5 }, // no dish at the home alley uses mango
    ]
    obj.sum = checksum(JSON.stringify(d))
    const s = deserialize(JSON.stringify(obj))!
    expect(s.farm.plots).toEqual(plotsFor(0).map((id) => (id === 'chili' ? { crop: 'chili', level: 2, startedAtSec: 5 } : { crop: null, level: 0, startedAtSec: 0 })))
  })

  it('rejects a bad farm', () => {
    const farm = (d: Record<string, unknown>) => d.farm as ReturnType<typeof createInitialState>['farm']
    expect(tampered((d) => (farm(d).plots = [{ crop: 'papaya', level: 9, startedAtSec: 0 }]))).toBeNull()
    expect(tampered((d) => (farm(d).plots = 'x' as never))).toBeNull()
    expect(tampered((d) => ((farm(d).pens as Record<string, unknown>).shrimp = 'x'))).toBeNull()
    expect(tampered((d) => ((d.pantry as Record<string, number>).pork = -1))).toBeNull()
    expect(tampered((d) => (farm(d).barn = 99))).toBeNull()
    expect(tampered((d) => (farm(d).hasFarmhand = 1 as never))).toBeNull()
    expect(tampered((d) => (farm(d).plots[0].startedAtSec = -1))).toBeNull()
    expect(tampered((d) => (farm(d).pens.pork.startedAtSec = -5))).toBeNull()
    expect(tampered((d) => (farm(d).pens.pork.level = 6))).toBeNull()
    expect(tampered((d) => (farm(d).plots[0].level = 1))).toBeNull() // a level on an empty plot
    expect(tampered((d) => (farm(d).plots[0] = { crop: 'rice', level: 0, startedAtSec: 0 }))).toBeNull()
    expect(tampered((d) => ((d.stations as Record<string, { readyMarketUnits: number }>)['moo-ping'].readyMarketUnits = -2))).toBeNull()
  })
})
