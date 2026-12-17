import { describe, expect, it } from 'vitest'
import { afterSow, tapEmptyPlot, tapSeed, type SeedTray } from '../../src/app/seedTray'
import { createInitialState } from '../../src/core/state'

const aimed: SeedTray = { plot: 1, seed: null, look: null }
const holding: SeedTray = { plot: null, seed: 'papaya', look: 'papaya' }

describe('tapping an empty plot', () => {
  it('opens the tray aimed at that plot', () => {
    expect(tapEmptyPlot(null, 1)).toEqual({ tray: aimed, sow: null })
  })

  it('moves the aim while no seed is held', () => {
    expect(tapEmptyPlot(aimed, 0)).toEqual({ tray: { ...aimed, plot: 0 }, sow: null })
  })

  it('sows the held seed straight away', () => {
    expect(tapEmptyPlot(holding, 2).sow).toEqual({ plot: 2, seed: 'papaya' })
  })
})

describe('tapping a seed', () => {
  it('sows it in the aimed plot and holds it', () => {
    expect(tapSeed(aimed, 'chili', true)).toEqual({ tray: { plot: null, seed: 'chili', look: 'chili' }, sow: { plot: 1, seed: 'chili' } })
  })

  it('only switches the held seed when no plot is aimed at', () => {
    expect(tapSeed(holding, 'chili', true)).toEqual({ tray: { plot: null, seed: 'chili', look: 'chili' }, sow: null })
  })

  it('explains a locked seed without sowing, dropping the aim or the held seed', () => {
    expect(tapSeed(aimed, 'rice', false)).toEqual({ tray: { ...aimed, look: 'rice' }, sow: null })
    expect(tapSeed(holding, 'rice', false)).toEqual({ tray: { ...holding, look: 'rice' }, sow: null })
  })
})

describe('after sowing', () => {
  it('stays open while a plot is empty and closes once none is', () => {
    const s = createInitialState(0)
    s.farm.plots[0].crop = 'papaya'
    expect(afterSow(s, holding)).toBe(holding)
    for (const p of s.farm.plots) p.crop = 'papaya'
    expect(afterSow(s, holding)).toBeNull()
  })
})
