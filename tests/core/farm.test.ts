import { describe, expect, it } from 'vitest'
import {
  buyFarmUpgrade, buyPlot, collectPen, harvest, harvestAll, hireFarmhand, plant, startPen,
} from '../../src/core/actions'
import { ANIMAL_IDS, BASE_PANTRY_CAP, CROPS, FARMHAND_COST, FARM_UPGRADES, LOCATIONS, MAX_PLOTS, pensFor, PLOT_COSTS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { cropYield, harvestWaste, isPenStuck, isPlotStuck, isRipe, pantryCap, penReady, plotCost, plotProgress, readyIngredient, ripeCount, stuckIngredients } from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'
import { openMenu } from './stock'

describe('plots', () => {
  it('plant sets crop and plantedAtSec = worldTimeSec; fails on a planted or out-of-range plot', () => {
    const s = openMenu(createInitialState(0))
    s.worldTimeSec = 12
    expect(plant(s, 0, 'rice')).toBe(true)
    expect(s.farm.plots[0]).toEqual({ crop: 'rice', plantedAtSec: 12 })
    expect(plant(s, 0, 'basil')).toBe(false)
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(plant(s, 2, 'rice')).toBe(false)
    expect(plant(s, -1, 'rice')).toBe(false)
  })

  it('ripens after growSec', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    s.worldTimeSec = 89.9
    expect(isRipe(s, 0)).toBe(false)
    s.worldTimeSec = 90
    expect(isRipe(s, 0)).toBe(true)
    s.worldTimeSec = 45
    expect(plotProgress(s, 0)).toBe(0.5)
    expect(plotProgress(s, 1)).toBe(0)
  })

  it('harvest on an unripe plot is a no-op', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    s.worldTimeSec = 10
    expect(harvest(s, 0)).toEqual([])
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(s.pantry.rice).toBe(0)
  })

  it('harvest adds yield, empties the plot, emits harvested', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    s.worldTimeSec = 90
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: CROPS.rice.yield }])
    expect(s.pantry.rice).toBe(CROPS.rice.yield)
    expect(s.farm.plots[0].crop).toBeNull()
  })

  it('plant refuses an animal', () => {
    const s = createInitialState(0)
    expect(plant(s, 0, 'pork' as never)).toBe(false)
    expect(s.farm.plots[0].crop).toBeNull()
  })
})

describe('pens', () => {
  it('work like plots', () => {
    const s = openMenu(createInitialState(0))
    expect(startPen(s, 'pork')).toBe(true)
    expect(startPen(s, 'pork')).toBe(false)
    s.worldTimeSec = CROPS.pork.growSec - 1
    expect(penReady(s, 'pork')).toBe(false)
    expect(collectPen(s, 'pork')).toEqual([])
    s.worldTimeSec = CROPS.pork.growSec
    expect(penReady(s, 'pork')).toBe(true)
    expect(collectPen(s, 'pork')).toEqual([{ type: 'harvested', from: { pen: 'pork' }, crop: 'pork', amount: CROPS.pork.yield }])
    expect(s.pantry.pork).toBe(CROPS.pork.yield)
    expect(s.farm.pens.pork.startedAtSec).toBeNull()
  })
})

describe('harvestAll', () => {
  it('collects every ripe plot and ready pen, leaving growing ones alone', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'basil')
    plant(s, 1, 'rice')
    startPen(s, 'pork')
    const allRipe = Math.max(CROPS.basil.growSec, CROPS.rice.growSec, CROPS.pork.growSec)
    s.worldTimeSec = allRipe - 1
    startPen(s, 'poultry')
    s.worldTimeSec = allRipe
    expect(ripeCount(s)).toBe(3)
    const events = harvestAll(s)
    expect(events.map((e) => e.type)).toEqual(['harvested', 'harvested', 'harvested'])
    expect(s.pantry.basil).toBe(CROPS.basil.yield)
    expect(s.pantry.rice).toBe(CROPS.rice.yield)
    expect(s.pantry.pork).toBe(CROPS.pork.yield)
    expect(s.pantry.poultry).toBe(0)
    expect(s.farm.pens.poultry.startedAtSec).toBe(allRipe - 1)
  })
})

describe('readyIngredient', () => {
  it('is null with nothing ripe', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    expect(readyIngredient(s)).toBeNull()
  })

  it('names what can be collected, pens before plots', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    s.worldTimeSec = CROPS.rice.growSec
    expect(readyIngredient(s)).toBe('rice')
    s.farm.pens.pork.startedAtSec = s.worldTimeSec - CROPS.pork.growSec
    expect(readyIngredient(s)).toBe('pork')
  })

  it('skips what the pantry has no room for', () => {
    const s = openMenu(createInitialState(0))
    plant(s, 0, 'rice')
    s.worldTimeSec = CROPS.rice.growSec
    s.pantry.rice = pantryCap(s)
    expect(readyIngredient(s)).toBeNull()
  })

  it('skips a pen this location does not show', () => {
    const s = openMenu(createInitialState(0))
    const hidden = ANIMAL_IDS.find((a) => !pensFor(s.locationIndex).includes(a))!
    s.worldTimeSec = 10_000
    s.farm.pens[hidden].startedAtSec = 0
    expect(readyIngredient(s)).toBeNull()
  })
})

describe('harvestWaste', () => {
  function ripeRice(plots: number) {
    const s = openMenu(createInitialState(0))
    for (let i = 0; i < plots; i++) plant(s, i, 'rice')
    s.worldTimeSec = CROPS.rice.growSec
    return s
  }

  it('is null while the shelf has any room, even for part of it', () => {
    const s = ripeRice(1)
    s.pantry.rice = pantryCap(s) - 1
    expect(harvestWaste(s, { plot: 0 })).toBeNull()
  })

  it('counts the whole crop on a full shelf', () => {
    const s = ripeRice(1)
    s.pantry.rice = pantryCap(s)
    expect(harvestWaste(s, { plot: 0 })).toEqual({ rice: cropYield(s, 'rice') })
    expect(harvestWaste(s, { plot: 1 })).toBeNull()
  })

  it('covers a ready pen', () => {
    const s = ripeRice(0)
    s.worldTimeSec = CROPS.pork.growSec
    s.farm.pens.pork.startedAtSec = 0
    s.pantry.pork = pantryCap(s)
    expect(harvestWaste(s, { pen: 'pork' })).toEqual({ pork: cropYield(s, 'pork') })
  })

  it('harvesting all loses exactly what it says, with the first plot filling the shelf', () => {
    const s = ripeRice(2)
    const y = cropYield(s, 'rice')
    s.pantry.rice = pantryCap(s) - y
    expect(harvestWaste(s, 'all')).toEqual({ rice: y })
    const got = harvestAll(s).reduce((sum, e) => sum + (e.type === 'harvested' ? e.amount : 0), 0)
    expect(got).toBe(2 * y - y)
  })
})

describe('pantry cap and fertilizer', () => {
  it('harvest clips at the pantry cap', () => {
    const s = openMenu(createInitialState(0))
    s.pantry.rice = BASE_PANTRY_CAP - 5
    plant(s, 0, 'rice')
    s.worldTimeSec = CROPS.rice.growSec
    expect(pantryCap(s)).toBe(BASE_PANTRY_CAP)
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 5 }])
    expect(s.pantry.rice).toBe(BASE_PANTRY_CAP)
  })

  it('fertilizer multiplies yield', () => {
    const s = createInitialState(0)
    expect(cropYield(s, 'rice')).toBe(CROPS.rice.yield)
    s.farm.fertilizer = 1
    const mult = FARM_UPGRADES.fertilizer.tiers[0].value
    expect(cropYield(s, 'rice')).toBe(Math.round(CROPS.rice.yield * mult))
    expect(cropYield(s, 'pork')).toBe(Math.round(CROPS.pork.yield * mult))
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
    expect(plotCost(s).toNumber()).toBe(PLOT_COSTS[0])
    s.locationIndex = 1
    expect(plotCost(s).toNumber()).toBe(PLOT_COSTS[0] * LOCATIONS[1].profitMultiplier)
  })

  it('buyPlot pays and adds an empty plot; stops at 9', () => {
    const s = createInitialState(0)
    s.cash = D(PLOT_COSTS[0] - 1)
    expect(buyPlot(s)).toBe(false)
    expect(s.farm.plots).toHaveLength(2)
    s.cash = D(1e7)
    expect(buyPlot(s)).toBe(true)
    expect(s.farm.plots).toHaveLength(3)
    expect(s.farm.plots[2]).toEqual({ crop: null, plantedAtSec: 0 })
    expect(s.cash.toNumber()).toBe(1e7 - PLOT_COSTS[0])
    while (s.farm.plots.length < MAX_PLOTS) expect(buyPlot(s)).toBe(true)
    const cash = s.cash.toNumber()
    expect(plotCost(s).toNumber()).toBe(Infinity)
    expect(buyPlot(s)).toBe(false)
    expect(s.cash.toNumber()).toBe(cash)
  })

  it('buyFarmUpgrade pays per tier and stops when maxed', () => {
    const s = createInitialState(0)
    const firstTier = FARM_UPGRADES.fertilizer.tiers[0].cost
    s.cash = D(firstTier - 1)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(false)
    s.cash = D(1e12)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(true)
    expect(s.farm.fertilizer).toBe(1)
    expect(s.cash.toNumber()).toBe(1e12 - firstTier)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(true)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(true)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(false)
    expect(s.farm.fertilizer).toBe(3)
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
  const ripeFarm = () => {
    const s = createInitialState(0)
    s.farm.hasFarmhand = true
    s.farm.plots[0] = { crop: 'papaya', plantedAtSec: 0 }
    s.farm.plots[1] = { crop: 'chili', plantedAtSec: 0 }
    s.farm.pens.pork.startedAtSec = 0
    s.worldTimeSec = 1000
    return s
  }

  it('a ripe plot or ready pen is stuck only when its shelf is full', () => {
    const s = ripeFarm()
    s.pantry.papaya = pantryCap(s)
    s.pantry.pork = pantryCap(s)
    expect(isPlotStuck(s, 0)).toBe(true)
    expect(isPlotStuck(s, 1)).toBe(false)
    expect(isPenStuck(s, 'pork')).toBe(true)
    expect(stuckIngredients(s)).toEqual(['papaya', 'pork'])
  })

  it('nothing is stuck without a farmhand, or while the crop still grows', () => {
    const s = ripeFarm()
    s.pantry.papaya = pantryCap(s)
    s.farm.hasFarmhand = false
    expect(isPlotStuck(s, 0)).toBe(false)
    expect(stuckIngredients(s)).toEqual([])
    s.farm.hasFarmhand = true
    s.worldTimeSec = 1
    expect(isPlotStuck(s, 0)).toBe(false)
  })

  it('lists each full ingredient once', () => {
    const s = ripeFarm()
    s.farm.plots[1] = { crop: 'papaya', plantedAtSec: 0 }
    s.pantry.papaya = pantryCap(s)
    expect(stuckIngredients(s)).toEqual(['papaya'])
  })
})
