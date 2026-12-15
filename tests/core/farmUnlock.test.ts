import { describe, expect, it } from 'vitest'
import { collectPen, harvest, plant, prestige, startPen } from '../../src/core/actions'
import { CROPS, LOCATIONS, STARTER_DISHES } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { canGrow, farmhandPass, ripeCount, shownIngredients, unlockingDish } from '../../src/core/farm'
import { createInitialState, starterPantry } from '../../src/core/state'

describe('starter stock', () => {
  it('covers STARTER_DISHES of each location\'s first dish', () => {
    expect(STARTER_DISHES).toBe(15)
    expect(starterPantry(0)).toMatchObject({ pork: 15, chili: 0, rice: 0 })
    expect(starterPantry(2)).toMatchObject({ rice: 15, poultry: 15, pork: 0 })
    expect(starterPantry(3)).toMatchObject({ pork: 15, flour: 15 })
  })

  it('a move opens the new location with its own starter stock', () => {
    const s = createInitialState(0)
    s.locationIndex = 1
    s.pantry.pork = 3
    s.cash = D(LOCATIONS[2].leaseCost)
    expect(prestige(s, 0)).toBe(true)
    expect(s.locationIndex).toBe(2)
    expect(s.pantry).toEqual(starterPantry(2))
  })
})

describe('farm unlocks follow the open menu', () => {
  it('a new game can only feed the pig pen', () => {
    const s = createInitialState(0)
    expect(canGrow(s, 'pork')).toBe(true)
    for (const id of ['chili', 'watermelon', 'papaya', 'rice', 'flour', 'tea', 'poultry', 'shrimp'] as const) expect(canGrow(s, id)).toBe(false)
    expect(plant(s, 0, 'chili')).toBe(false)
    expect(startPen(s, 'poultry')).toBe(false)
    expect(startPen(s, 'pork')).toBe(true)
  })

  it('opening ส้มตำ unlocks chili and papaya', () => {
    const s = createInitialState(0)
    s.stations['som-tam'].level = 1
    expect(plant(s, 0, 'chili')).toBe(true)
    expect(plant(s, 1, 'papaya')).toBe(true)
    expect(canGrow(s, 'watermelon')).toBe(false)
    expect(canGrow(s, 'flour')).toBe(false)
  })

  it('a crop sown before it locked still ripens and harvests', () => {
    const s = createInitialState(0)
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    s.farm.pens.shrimp.startedAtSec = 0
    s.worldTimeSec = CROPS.shrimp.growSec
    expect(harvest(s, 0)).toHaveLength(1)
    expect(collectPen(s, 'shrimp')).toHaveLength(1)
    expect(s.pantry.rice).toBe(CROPS.rice.yield)
    expect(plant(s, 0, 'rice')).toBe(false)
  })

  it('unlockingDish names the first locked station here that uses it', () => {
    const s = createInitialState(0)
    expect(unlockingDish(s, 'chili')).toBe('som-tam')
    expect(unlockingDish(s, 'flour')).toBe('pad-thai')
    expect(unlockingDish(s, 'tea')).toBe('cha-thai')
    expect(unlockingDish(s, 'shrimp')).toBe('pad-thai')
    expect(unlockingDish(s, 'rice')).toBeNull()
  })
})

describe('moving location', () => {
  it('the farmhand still collects a pen left running at an earlier location', () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    s.farm.hasFarmhand = true
    s.pantry.pork = 0
    s.farm.pens.pork.startedAtSec = 0
    s.worldTimeSec = CROPS.pork.growSec
    expect(ripeCount(s)).toBe(1)
    farmhandPass(s)
    expect(s.pantry.pork).toBe(CROPS.pork.yield)
    expect(s.farm.pens.pork.startedAtSec).toBeNull() // hang's menu uses no pork
  })

  it('a crop from the old menu stays harvestable after a move', () => {
    const s = createInitialState(0)
    s.farm.plots[0] = { crop: 'papaya', plantedAtSec: 0 }
    s.locationIndex = 4
    s.worldTimeSec = CROPS.papaya.growSec
    expect(harvest(s, 0)).toHaveLength(1)
    expect(canGrow(s, 'papaya')).toBe(false)
  })

  it('cannot start a pen the location does not use', () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    expect(startPen(s, 'pork')).toBe(false)
    expect(startPen(s, 'poultry')).toBe(true)
  })
})

describe('shownIngredients', () => {
  it("shows this location's ingredients plus leftovers", () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    s.pantry.pork = 0
    s.pantry.chili = 3
    expect(shownIngredients(s)).toEqual(['poultry', 'crab', 'rice', 'flour', 'shallot', 'mango', 'coconut', 'tea', 'chili'])
  })
})
