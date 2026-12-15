import { describe, expect, it } from 'vitest'
import {
  buyFarmUpgrade, buyPlot, collectPen, harvest, harvestAll, hireFarmhand, plant, startPen,
} from '../../src/core/actions'
import { FARMHAND_COST, MAX_PLOTS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { cropYield, isRipe, pantryCap, penReady, plotCost, plotProgress, ripeCount } from '../../src/core/farm'
import { createInitialState } from '../../src/core/state'

describe('plots', () => {
  it('plant sets crop and plantedAtSec = worldTimeSec; fails on a planted or out-of-range plot', () => {
    const s = createInitialState(0)
    s.worldTimeSec = 12
    expect(plant(s, 0, 'rice')).toBe(true)
    expect(s.farm.plots[0]).toEqual({ crop: 'rice', plantedAtSec: 12 })
    expect(plant(s, 0, 'herb')).toBe(false)
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(plant(s, 2, 'rice')).toBe(false)
    expect(plant(s, -1, 'rice')).toBe(false)
  })

  it('ripens after growSec', () => {
    const s = createInitialState(0)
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
    const s = createInitialState(0)
    plant(s, 0, 'rice')
    s.worldTimeSec = 10
    expect(harvest(s, 0)).toEqual([])
    expect(s.farm.plots[0].crop).toBe('rice')
    expect(s.pantry.rice).toBe(0)
  })

  it('harvest adds yield, empties the plot, emits harvested', () => {
    const s = createInitialState(0)
    plant(s, 0, 'rice')
    s.worldTimeSec = 90
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 8 }])
    expect(s.pantry.rice).toBe(8)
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
    const s = createInitialState(0)
    expect(startPen(s, 'pork')).toBe(true)
    expect(startPen(s, 'pork')).toBe(false)
    s.worldTimeSec = 179
    expect(penReady(s, 'pork')).toBe(false)
    expect(collectPen(s, 'pork')).toEqual([])
    s.worldTimeSec = 180
    expect(penReady(s, 'pork')).toBe(true)
    expect(collectPen(s, 'pork')).toEqual([{ type: 'harvested', from: { pen: 'pork' }, crop: 'pork', amount: 12 }])
    expect(s.pantry.pork).toBe(12)
    expect(s.farm.pens.pork.startedAtSec).toBeNull()
  })
})

describe('harvestAll', () => {
  it('collects every ripe plot and ready pen, leaving growing ones alone', () => {
    const s = createInitialState(0)
    plant(s, 0, 'herb')
    plant(s, 1, 'rice')
    startPen(s, 'pork')
    s.worldTimeSec = 40
    startPen(s, 'poultry')
    s.worldTimeSec = 180
    expect(ripeCount(s)).toBe(3)
    const events = harvestAll(s)
    expect(events.map((e) => e.type)).toEqual(['harvested', 'harvested', 'harvested'])
    expect(s.pantry.herb).toBe(4)
    expect(s.pantry.rice).toBe(8)
    expect(s.pantry.pork).toBe(12)
    expect(s.pantry.poultry).toBe(0)
    expect(s.farm.pens.poultry.startedAtSec).toBe(40)
  })
})

describe('pantry cap and fertilizer', () => {
  it('harvest clips at the pantry cap', () => {
    const s = createInitialState(0)
    s.pantry.rice = 15
    plant(s, 0, 'rice')
    s.worldTimeSec = 90
    expect(pantryCap(s)).toBe(20)
    expect(harvest(s, 0)).toEqual([{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 5 }])
    expect(s.pantry.rice).toBe(20)
  })

  it('fertilizer multiplies yield', () => {
    const s = createInitialState(0)
    expect(cropYield(s, 'rice')).toBe(8)
    s.farm.fertilizer = 1
    expect(cropYield(s, 'rice')).toBe(12)
    expect(cropYield(s, 'pork')).toBe(18)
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
    expect(plotCost(s).toNumber()).toBe(100)
    s.locationIndex = 1
    expect(plotCost(s).toNumber()).toBe(300)
  })

  it('buyPlot pays and adds an empty plot; stops at 9', () => {
    const s = createInitialState(0)
    s.cash = D(99)
    expect(buyPlot(s)).toBe(false)
    expect(s.farm.plots).toHaveLength(2)
    s.cash = D(1e12)
    expect(buyPlot(s)).toBe(true)
    expect(s.farm.plots).toHaveLength(3)
    expect(s.farm.plots[2]).toEqual({ crop: null, plantedAtSec: 0 })
    expect(s.cash.toNumber()).toBe(1e12 - 100)
    while (s.farm.plots.length < MAX_PLOTS) expect(buyPlot(s)).toBe(true)
    const cash = s.cash.toNumber()
    expect(plotCost(s).toNumber()).toBe(Infinity)
    expect(buyPlot(s)).toBe(false)
    expect(s.cash.toNumber()).toBe(cash)
  })

  it('buyFarmUpgrade pays per tier and stops when maxed', () => {
    const s = createInitialState(0)
    s.cash = D(499)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(false)
    s.cash = D(1e12)
    expect(buyFarmUpgrade(s, 'fertilizer')).toBe(true)
    expect(s.farm.fertilizer).toBe(1)
    expect(s.cash.toNumber()).toBe(1e12 - 500)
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
