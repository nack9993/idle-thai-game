import { describe, expect, it } from 'vitest'
import { DISH } from '../../src/art/pixels'
import { ANIMAL_IDS, dishFor, INGREDIENT_IDS, LOCATIONS, MAX_PLOTS, MENUS, PEN_ORDER, PLANT_IDS, PLOT_COSTS, RECIPES, START_PLOTS, STATIONS } from '../../src/core/data'
import { createInitialState } from '../../src/core/state'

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

describe('farm data', () => {
  it('gives every dish a recipe of 1–3 units', () => {
    for (const menu of Object.values(MENUS)) for (const d of Object.values(menu)) {
      const units = Object.values(RECIPES[d.id]).reduce((a, b) => a + b!, 0)
      expect(units, d.id).toBeGreaterThanOrEqual(1)
      expect(units, d.id).toBeLessThanOrEqual(3)
    }
  })
  it('uses every ingredient in some recipe', () => {
    const used = new Set(Object.values(RECIPES).flatMap((r) => Object.keys(r)))
    for (const id of INGREDIENT_IDS) expect(used.has(id), id).toBe(true)
  })
  it('matches the spec recipes', () => {
    expect(RECIPES['moo-ping']).toEqual({ pork: 1 })
    expect(RECIPES['tom-yum-kung']).toEqual({ seafood: 1, herb: 2 })
    expect(RECIPES['cha-thai']).toEqual({ tea: 2 })
  })
  it('has one plot price per buyable plot', () => expect(PLOT_COSTS).toHaveLength(MAX_PLOTS - START_PLOTS))
  it('starts a new game with 2 empty plots and starter pork for 15 หมูปิ้ง', () => {
    const s = createInitialState(0)
    expect(s.farm).toEqual({ plots: [{ crop: null, plantedAtSec: 0 }, { crop: null, plantedAtSec: 0 }], pens: { pork: { startedAtSec: null }, poultry: { startedAtSec: null }, seafood: { startedAtSec: null } }, fertilizer: 0, barn: 0, hasFarmhand: false })
    expect(s.pantry).toEqual(Object.fromEntries(INGREDIENT_IDS.map((id) => [id, id === 'pork' ? 15 : 0])))
    expect(s.stations['moo-ping'].readyMarketUnits).toBe(0)
  })
})

describe('farm ids', () => {
  it('shows every animal in exactly one pen', () => {
    expect([...PEN_ORDER].sort()).toEqual([...ANIMAL_IDS].sort())
  })

  it('splits every ingredient into an animal or a plant', () => {
    expect([...ANIMAL_IDS, ...PLANT_IDS].sort()).toEqual([...INGREDIENT_IDS].sort())
  })
})
