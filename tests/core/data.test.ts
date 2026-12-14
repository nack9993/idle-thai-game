import { describe, expect, it } from 'vitest'
import { DISH } from '../../src/art/pixels'
import { dishFor, LOCATIONS, MENUS, STATIONS } from '../../src/core/data'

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

  it('gives every location a full menu with its own dishes, each with a sprite', () => {
    const seen = new Set<string>()
    for (const loc of LOCATIONS) {
      const menu = MENUS[loc.id]
      expect(Object.keys(menu).sort()).toEqual(STATIONS.map((s) => s.id).sort())
      for (const d of Object.values(menu)) {
        expect(seen.has(d.id), `${d.id} reused`).toBe(false)
        seen.add(d.id)
        expect(DISH[d.id], `${d.id} sprite`).toBeDefined()
      }
    }
  })

  it('keeps the home alley menu and picks dishes by location', () => {
    expect(dishFor(0, 'moo-ping').nameTh).toBe('หมูปิ้ง')
    expect(dishFor(1, 'moo-ping').id).toBe('luk-chin-ping')
    expect(dishFor(99, 'cha-thai').id).toBe('cha-thai-pun')
  })
})
