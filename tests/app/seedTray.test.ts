import { describe, expect, it } from 'vitest'
import { tapEmptyPlot, tapSeed } from '../../src/app/seedTray'

describe('tapping an empty plot', () => {
  it('opens the tray for that plot without sowing', () => {
    expect(tapEmptyPlot(1)).toEqual({ plot: 1, look: null })
  })
})

describe('tapping a seed', () => {
  it('sows it in the chosen plot and closes the tray, so the next plot asks again', () => {
    expect(tapSeed({ plot: 1, look: null }, 'chili', true)).toEqual({ tray: null, sow: { plot: 1, seed: 'chili' } })
  })

  it('explains a locked seed without sowing, and keeps the plot', () => {
    expect(tapSeed({ plot: 1, look: null }, 'rice', false)).toEqual({ tray: { plot: 1, look: 'rice' }, sow: null })
  })
})
