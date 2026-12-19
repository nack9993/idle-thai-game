import { describe, expect, it } from 'vitest'
import {
  buyAnimal, buyFarmUpgrade, buyPlant, collectPen, harvest, harvestAll, hireFarmhand, levelUpSpot,
} from '../../src/core/actions'
import {
  ANIMAL_IDS, BASE_PANTRY_CAP, CROPS, FARMHAND_COST, FARM_UPGRADES, LEVEL_COST_MULT, LOCATIONS, MAX_FARM_LEVEL, MAX_PLOTS, pensFor, plotsFor, STATIONS, STORE_CYCLES,
} from '../../src/core/data'
import { D } from '../../src/core/decimal'
import {
  buyCost, cycleProgress, harvestWaste, hasPlant, isPenStuck, isPlotStuck, isRipe, levelUpCost, pantryCap, penReady, pileFull, pileOf, emptyPlots, plotPlant, plotProgress,
  readyIngredient, ripeCount, stuckIngredients,
} from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'
import { openMenu } from './stock'

/** ตึกแถว with every dish open, an empty pantry and plenty of cash. */
const farmGame = (): GameState => {
  const s = openMenu(createInitialState(0))
  s.cash = D(1e9)
  return s
}
const RICE = CROPS.rice.growSec

describe('buying a plant', () => {
  it('pays, plants at level 1 from now; refuses a used, missing or unknown plot', () => {
    const s = farmGame()
    s.worldTimeSec = 12
    expect(buyPlant(s, 0, 'rice')).toBe(true)
    expect(s.farm.plots[0]).toEqual({ crop: 'rice', level: 1, startedAtSec: 12 })
    expect(s.cash.toNumber()).toBe(1e9 - CROPS.rice.cost * LOCATIONS[2].profitMultiplier)
    expect(buyPlant(s, 0, 'basil')).toBe(false)
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(buyPlant(s, 2, 'rice')).toBe(false)
    expect(buyPlant(s, -1, 'rice')).toBe(false)
  })

  it('needs the cash', () => {
    const s = farmGame()
    s.cash = buyCost(s, 'rice').sub(1)
    expect(buyPlant(s, 0, 'rice')).toBe(false)
    expect(s.farm.plots[0].crop).toBeNull()
  })

  it('refuses an animal', () => {
    const s = farmGame()
    expect(buyPlant(s, 0, 'pork' as never)).toBe(false)
    expect(s.farm.plots[0].crop).toBeNull()
  })
})

describe('a bought plant', () => {
  it('makes one unit per growSec and keeps the cycle under way', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE - 0.1
    expect(isRipe(s, 0)).toBe(false)
    s.worldTimeSec = RICE * 2.5
    expect(pileOf(s, { plot: 0 })).toBe(2)
    expect(plotProgress(s, 0)).toBeCloseTo(0.5)
    expect(plotProgress(s, 1)).toBe(0)
  })

  it('collect moves the pile to the pantry, keeps the plant and the partial cycle', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE * 2.5
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 2 }])
    expect(s.pantry.rice).toBe(2)
    expect(s.farm.plots[0]).toEqual({ crop: 'rice', level: 1, startedAtSec: RICE * 2 })
    expect(plotProgress(s, 0)).toBeCloseTo(0.5)
    expect(harvest(s, 0)).toEqual([])
  })

  it('piles up to STORE_CYCLES cycles, then stops until collected', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE * (STORE_CYCLES + 7.5)
    expect(pileOf(s, { plot: 0 })).toBe(STORE_CYCLES)
    expect(pileFull(s, { plot: 0 })).toBe(true)
    expect(cycleProgress(s, { plot: 0 })).toBe(1)
    harvest(s, 0)
    expect(s.pantry.rice).toBe(STORE_CYCLES)
    // A full pile starts afresh: no hidden backlog.
    expect(s.farm.plots[0].startedAtSec).toBe(s.worldTimeSec)
    expect(pileOf(s, { plot: 0 })).toBe(0)
  })

  it('gives `level` units per cycle and holds `level` times as many', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    expect(levelUpSpot(s, { plot: 0 })).toBe(true)
    expect(levelUpSpot(s, { plot: 0 })).toBe(true)
    expect(s.farm.plots[0].level).toBe(3)
    s.worldTimeSec = RICE * 2
    expect(pileOf(s, { plot: 0 })).toBe(6)
    s.worldTimeSec = RICE * 100
    expect(pileOf(s, { plot: 0 })).toBe(3 * STORE_CYCLES)
  })
})

describe('levels', () => {
  it('cost a multiple of the plant price, and stop at MAX_FARM_LEVEL', () => {
    const s = farmGame()
    expect(levelUpCost(s, { plot: 0 }).toNumber()).toBe(Infinity)
    buyPlant(s, 0, 'rice')
    expect(levelUpCost(s, { plot: 0 }).toNumber()).toBe(buyCost(s, 'rice').toNumber() * LEVEL_COST_MULT[0])
    while (s.farm.plots[0].level < MAX_FARM_LEVEL) expect(levelUpSpot(s, { plot: 0 })).toBe(true)
    const cash = s.cash.toNumber()
    expect(levelUpSpot(s, { plot: 0 })).toBe(false)
    expect(s.cash.toNumber()).toBe(cash)
  })

  it('need the cash', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.cash = levelUpCost(s, { plot: 0 }).sub(1)
    expect(levelUpSpot(s, { plot: 0 })).toBe(false)
    expect(s.farm.plots[0].level).toBe(1)
  })
})

describe('pens', () => {
  it('buy an animal once, then work like plants', () => {
    const s = farmGame()
    expect(buyAnimal(s, 'pork')).toBe(true)
    expect(buyAnimal(s, 'pork')).toBe(false)
    expect(s.farm.pens.pork).toEqual({ level: 1, startedAtSec: 0 })
    s.worldTimeSec = CROPS.pork.growSec - 1
    expect(penReady(s, 'pork')).toBe(false)
    expect(collectPen(s, 'pork')).toEqual([])
    s.worldTimeSec = CROPS.pork.growSec
    expect(penReady(s, 'pork')).toBe(true)
    expect(collectPen(s, 'pork')).toEqual([{ type: 'harvested', from: { pen: 'pork' }, crop: 'pork', amount: 1 }])
    expect(s.pantry.pork).toBe(1)
    expect(s.farm.pens.pork.level).toBe(1)
    expect(levelUpSpot(s, { pen: 'pork' })).toBe(true)
    expect(s.farm.pens.pork.level).toBe(2)
  })

  it('need the cash', () => {
    const s = farmGame()
    s.cash = buyCost(s, 'pork').sub(1)
    expect(buyAnimal(s, 'pork')).toBe(false)
    expect(s.farm.pens.pork.level).toBe(0)
  })
})

describe('harvestAll', () => {
  it('collects every plot and pen with a pile, leaving the rest alone', () => {
    const s = farmGame()
    buyPlant(s, 2, 'basil')
    buyPlant(s, 0, 'rice')
    buyAnimal(s, 'pork')
    const allReady = Math.max(CROPS.basil.growSec, RICE, CROPS.pork.growSec)
    s.worldTimeSec = allReady - 1
    buyAnimal(s, 'poultry')
    s.worldTimeSec = allReady
    expect(ripeCount(s)).toBe(3)
    const events = harvestAll(s)
    expect(events.map((e) => e.type)).toEqual(['harvested', 'harvested', 'harvested'])
    expect(s.pantry.basil).toBe(Math.floor(allReady / CROPS.basil.growSec))
    expect(s.pantry.rice).toBe(Math.floor(allReady / RICE))
    expect(s.pantry.pork).toBe(1)
    expect(s.pantry.poultry).toBe(0)
    expect(s.farm.pens.poultry.startedAtSec).toBe(allReady - 1)
  })
})

describe('readyIngredient', () => {
  it('is null with nothing ready', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    expect(readyIngredient(s)).toBeNull()
  })

  it('names what can be collected, pens before plots', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE
    expect(readyIngredient(s)).toBe('rice')
    s.farm.pens.pork = { level: 1, startedAtSec: s.worldTimeSec - CROPS.pork.growSec }
    expect(readyIngredient(s)).toBe('pork')
  })

  it('skips what the pantry has no room for', () => {
    const s = farmGame()
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE
    s.pantry.rice = pantryCap(s)
    expect(readyIngredient(s)).toBeNull()
  })

  it('skips a pen this location does not show', () => {
    const s = farmGame()
    const hidden = ANIMAL_IDS.find((a) => !pensFor(s.locationIndex).includes(a))!
    s.worldTimeSec = 10_000
    s.farm.pens[hidden] = { level: 1, startedAtSec: 0 }
    expect(readyIngredient(s)).toBeNull()
  })
})

describe('harvestWaste', () => {
  /** `plots` rice plants with `cycles` units each. */
  function riceFarm(plots: number, cycles = 3) {
    const s = farmGame()
    for (let i = 0; i < plots; i++) s.farm.plots[i] = { crop: 'rice', level: 1, startedAtSec: 0 }
    s.worldTimeSec = RICE * cycles
    return s
  }

  it('is null while the shelf has any room, even for part of it', () => {
    const s = riceFarm(1)
    s.pantry.rice = pantryCap(s) - 1
    expect(harvestWaste(s, { plot: 0 })).toBeNull()
  })

  it('counts the whole pile on a full shelf', () => {
    const s = riceFarm(1)
    s.pantry.rice = pantryCap(s)
    expect(harvestWaste(s, { plot: 0 })).toEqual({ rice: 3 })
    expect(harvestWaste(s, { plot: 1 })).toBeNull()
  })

  it('covers a ready pen', () => {
    const s = riceFarm(0)
    s.worldTimeSec = CROPS.pork.growSec
    s.farm.pens.pork = { level: 1, startedAtSec: 0 }
    s.pantry.pork = pantryCap(s)
    expect(harvestWaste(s, { pen: 'pork' })).toEqual({ pork: 1 })
  })

  it('harvesting all loses exactly what it says, with the first plot filling the shelf', () => {
    const s = riceFarm(2)
    s.pantry.rice = pantryCap(s) - 3
    expect(harvestWaste(s, 'all')).toEqual({ rice: 3 })
    const got = harvestAll(s).reduce((sum, e) => sum + (e.type === 'harvested' ? e.amount : 0), 0)
    expect(got).toBe(3)
  })
})

describe('pantry cap', () => {
  it('collect clips at the pantry cap', () => {
    const s = farmGame()
    s.pantry.rice = BASE_PANTRY_CAP - 2
    buyPlant(s, 0, 'rice')
    s.worldTimeSec = RICE * 5
    expect(pantryCap(s)).toBe(BASE_PANTRY_CAP)
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 2 }])
    expect(s.pantry.rice).toBe(BASE_PANTRY_CAP)
  })

  it('barn raises the cap', () => {
    const s = createInitialState(0)
    s.farm.barn = 2
    expect(pantryCap(s)).toBe(150)
  })
})

describe('purchases', () => {
  it('farm prices scale with location', () => {
    const s = createInitialState(0)
    expect(buyCost(s, 'papaya').toNumber()).toBe(CROPS.papaya.cost)
    s.locationIndex = 1
    expect(buyCost(s, 'papaya').toNumber()).toBe(CROPS.papaya.cost * LOCATIONS[1].profitMultiplier)
  })

  it('has one plot per plant of the menu, each for its own plant', () => {
    const s = createInitialState(0)
    expect(s.farm.plots).toHaveLength(plotsFor(0).length)
    expect(s.farm.plots.every((p) => p.crop === null && p.level === 0)).toBe(true)
    plotsFor(0).forEach((id, i) => expect(plotPlant(s, i)).toBe(id))
    expect(plotPlant(s, plotsFor(0).length)).toBeNull()
    expect(Math.max(...LOCATIONS.map((_, i) => plotsFor(i).length))).toBe(MAX_PLOTS)
  })

  it('buyPlant only buys the plot\'s own plant', () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    for (const id of STATIONS.map((d) => d.id)) s.stations[id].level = 1
    const [first, second] = plotsFor(0)
    expect(buyPlant(s, 0, second)).toBe(false)
    expect(buyPlant(s, 0, first)).toBe(true)
    expect(s.farm.plots[0]).toMatchObject({ crop: first, level: 1 })
  })

  it('prestige gives the next location its own empty plots', () => {
    const s = createInitialState(0)
    s.farm.plots[0] = { crop: plotsFor(0)[0], level: 3, startedAtSec: 0 }
    const next = { ...s, locationIndex: 1 }
    expect(emptyPlots(1)).toHaveLength(plotsFor(1).length)
    expect(plotPlant(next, 0)).toBe(plotsFor(1)[0])
  })

  it('buyFarmUpgrade pays per barn tier and stops when maxed', () => {
    const s = createInitialState(0)
    const firstTier = FARM_UPGRADES.barn.tiers[0].cost
    s.cash = D(firstTier - 1)
    expect(buyFarmUpgrade(s, 'barn')).toBe(false)
    s.cash = D(1e12)
    expect(buyFarmUpgrade(s, 'barn')).toBe(true)
    expect(s.farm.barn).toBe(1)
    expect(s.cash.toNumber()).toBe(1e12 - firstTier)
    while (buyFarmUpgrade(s, 'barn'));
    expect(s.farm.barn).toBe(FARM_UPGRADES.barn.tiers.length)
  })

  it('hireFarmhand pays once', () => {
    const s = createInitialState(0)
    s.cash = D(FARMHAND_COST - 1)
    expect(hireFarmhand(s)).toBe(false)
    s.cash = D(FARMHAND_COST * 2)
    expect(hireFarmhand(s)).toBe(true)
    expect(s.farm.hasFarmhand).toBe(true)
    expect(hireFarmhand(s)).toBe(false)
    expect(s.cash.toNumber()).toBe(FARMHAND_COST)
  })
})

describe('farmhand blocked by a full pantry', () => {
  const readyFarm = () => {
    const s = createInitialState(0)
    s.farm.hasFarmhand = true
    s.farm.plots[0] = { crop: 'papaya', level: 1, startedAtSec: 0 }
    s.farm.plots[1] = { crop: 'chili', level: 1, startedAtSec: 0 }
    s.farm.pens.pork = { level: 1, startedAtSec: 0 }
    s.worldTimeSec = 1000
    return s
  }

  it('a plot or pen with a pile is stuck only when its shelf is full', () => {
    const s = readyFarm()
    s.pantry.papaya = pantryCap(s)
    s.pantry.pork = pantryCap(s)
    expect(isPlotStuck(s, 0)).toBe(true)
    expect(isPlotStuck(s, 1)).toBe(false)
    expect(isPenStuck(s, 'pork')).toBe(true)
    expect(stuckIngredients(s)).toEqual(['papaya', 'pork'])
  })

  it('nothing is stuck without a farmhand, or while nothing has piled up', () => {
    const s = readyFarm()
    s.pantry.papaya = pantryCap(s)
    s.farm.hasFarmhand = false
    expect(isPlotStuck(s, 0)).toBe(false)
    expect(stuckIngredients(s)).toEqual([])
    s.farm.hasFarmhand = true
    s.worldTimeSec = 1
    expect(isPlotStuck(s, 0)).toBe(false)
  })

  it('lists each full ingredient once', () => {
    const s = readyFarm()
    s.farm.plots[1] = { crop: 'papaya', level: 1, startedAtSec: 0 }
    s.pantry.papaya = pantryCap(s)
    expect(stuckIngredients(s)).toEqual(['papaya'])
  })
})

describe('one plant of each kind', () => {
  it('refuses a second plant of a kind already growing, but allows another kind', () => {
    const s = farmGame()
    expect(buyPlant(s, 0, 'rice')).toBe(true)
    const cash = s.cash.toNumber()
    expect(buyPlant(s, 1, 'rice')).toBe(false)
    expect(s.cash.toNumber()).toBe(cash)
    expect(hasPlant(s, 'rice')).toBe(true)
    expect(buyPlant(s, 2, 'basil')).toBe(true)
  })
})
