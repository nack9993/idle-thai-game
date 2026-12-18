import { describe, expect, it } from 'vitest'
import { buyAnimal, buyPlant, collectPen, harvest, prestige } from '../../src/core/actions'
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
  const rich = () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    return s
  }

  it('a new game can only buy a pig', () => {
    const s = rich()
    expect(canGrow(s, 'pork')).toBe(true)
    for (const id of ['chili', 'watermelon', 'papaya', 'rice', 'flour', 'tea', 'poultry', 'shrimp'] as const) expect(canGrow(s, id)).toBe(false)
    expect(buyPlant(s, 0, 'chili')).toBe(false)
    expect(buyAnimal(s, 'poultry')).toBe(false)
    expect(buyAnimal(s, 'pork')).toBe(true)
  })

  it('opening ส้มตำ unlocks chili and papaya', () => {
    const s = rich()
    s.stations['som-tam'].level = 1
    expect(buyPlant(s, 0, 'chili')).toBe(true)
    expect(buyPlant(s, 1, 'papaya')).toBe(true)
    expect(canGrow(s, 'watermelon')).toBe(false)
    expect(canGrow(s, 'flour')).toBe(false)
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
  it('leaves plants and animals behind; plots, barn and farmhand move along', () => {
    const s = rich0()
    s.stations['som-tam'].level = 1
    buyPlant(s, 0, 'papaya')
    buyAnimal(s, 'pork')
    s.farm.barn = 1
    s.farm.hasFarmhand = true
    s.farm.plots.push({ crop: null, level: 0, startedAtSec: 0 })
    s.locationIndex = 1
    s.cash = D(LOCATIONS[2].leaseCost)
    expect(prestige(s, 0)).toBe(true)
    expect(s.farm.plots).toEqual([0, 1, 2].map(() => ({ crop: null, level: 0, startedAtSec: 0 })))
    expect(s.farm.pens.pork).toEqual({ level: 0, startedAtSec: 0 })
    expect(s.farm.barn).toBe(1)
    expect(s.farm.hasFarmhand).toBe(true)
  })

  it('cannot buy an animal the location does not use', () => {
    const s = rich0()
    s.locationIndex = 4
    expect(buyAnimal(s, 'pork')).toBe(false)
    expect(buyAnimal(s, 'poultry')).toBe(true)
  })
})

function rich0() {
  const s = createInitialState(0)
  s.cash = D(1e9)
  return s
}

describe('shownIngredients', () => {
  it("shows this location's ingredients plus leftovers", () => {
    const s = createInitialState(0)
    s.locationIndex = 4
    s.pantry.pork = 0
    s.pantry.chili = 3
    expect(shownIngredients(s)).toEqual(['flour', 'poultry', 'shallot', 'coconut', 'crab', 'rice', 'mango', 'tea', 'chili'])
  })
})
