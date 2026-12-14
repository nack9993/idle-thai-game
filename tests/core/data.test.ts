import { describe, expect, it } from 'vitest'
import { LOCATIONS, STATIONS } from '../../src/core/data'

describe('data tables', () => {
  it('lists dishes in spec order', () => {
    expect(STATIONS.map((s) => s.id)).toEqual(['moo-ping', 'som-tam', 'pad-thai', 'kuay-tiew', 'cha-thai'])
  })

  it('has strictly increasing unlock costs starting at 0', () => {
    expect(STATIONS[0].unlockCost).toBe(0)
    for (let i = 1; i < STATIONS.length; i++) {
      expect(STATIONS[i].unlockCost).toBeGreaterThan(STATIONS[i - 1].unlockCost)
    }
  })

  it('lists locations in spec order with increasing multipliers', () => {
    expect(LOCATIONS.map((l) => l.id)).toEqual(['soi', 'talad-nat', 'tuek-thaew', 'yaowarat', 'hang'])
    for (let i = 1; i < LOCATIONS.length; i++) {
      expect(LOCATIONS[i].profitMultiplier).toBeGreaterThan(LOCATIONS[i - 1].profitMultiplier)
    }
  })
})
