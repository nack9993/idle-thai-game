import { describe, expect, it } from 'vitest'
import { collectPen, harvest, plant, prestige, startPen } from '../../src/core/actions'
import { CROPS, LOCATIONS, STARTER_DISHES } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { canGrow, unlockingDish } from '../../src/core/farm'
import { createInitialState, starterPantry } from '../../src/core/state'

describe('starter stock', () => {
  it('covers STARTER_DISHES of each location\'s first dish', () => {
    expect(STARTER_DISHES).toBe(15)
    expect(starterPantry(0)).toMatchObject({ pork: 15, herb: 0, rice: 0 })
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
    for (const id of ['herb', 'fruit', 'papaya', 'rice', 'flour', 'tea', 'poultry', 'seafood'] as const) expect(canGrow(s, id)).toBe(false)
    expect(plant(s, 0, 'herb')).toBe(false)
    expect(startPen(s, 'poultry')).toBe(false)
    expect(startPen(s, 'pork')).toBe(true)
  })

  it('opening ส้มตำ unlocks herbs and papaya', () => {
    const s = createInitialState(0)
    s.stations['som-tam'].level = 1
    expect(plant(s, 0, 'herb')).toBe(true)
    expect(plant(s, 1, 'papaya')).toBe(true)
    expect(canGrow(s, 'fruit')).toBe(false)
    expect(canGrow(s, 'flour')).toBe(false)
  })

  it('a crop sown before it locked still ripens and harvests', () => {
    const s = createInitialState(0)
    s.farm.plots[0] = { crop: 'rice', plantedAtSec: 0 }
    s.farm.pens.seafood.startedAtSec = 0
    s.worldTimeSec = CROPS.seafood.growSec
    expect(harvest(s, 0)).toHaveLength(1)
    expect(collectPen(s, 'seafood')).toHaveLength(1)
    expect(s.pantry.rice).toBe(CROPS.rice.yield)
    expect(plant(s, 0, 'rice')).toBe(false)
  })

  it('unlockingDish names the first locked station here that uses it', () => {
    const s = createInitialState(0)
    expect(unlockingDish(s, 'herb')).toBe('som-tam')
    expect(unlockingDish(s, 'flour')).toBe('pad-thai')
    expect(unlockingDish(s, 'tea')).toBe('cha-thai')
    expect(unlockingDish(s, 'seafood')).toBeNull()
  })
})
