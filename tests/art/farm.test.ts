import { describe, expect, it } from 'vitest'
import {
  ANIMAL,
  ANIMAL_STEP,
  BARN,
  COMPOST,
  FARMHAND,
  HARVEST_FLOUR,
  HIRE_SIGN,
  INGREDIENT,
  PLANT_RIPE,
  PLANT_STAGES,
  plantStage,
  PLOT_HOLE,
  PRICE_SIGN,
  TREE,
  TREE_FRUIT,
} from '../../src/art/farm'
import { ICON, PAL, type Sprite, spriteRuns } from '../../src/art/pixels'
import { ANIMAL_IDS, INGREDIENT_IDS, PLANT_IDS } from '../../src/core/data'
import type { AnimalId } from '../../src/core/types'

const all: [string, Sprite][] = [
  ...Object.entries(INGREDIENT).map(([id, s]): [string, Sprite] => [`ingredient ${id}`, s]),
  ...Object.entries(PLANT_STAGES).flatMap(([id, stages]) => stages.map((s, i): [string, Sprite] => [`plant ${id} stage ${i}`, s])),
  ...Object.entries(ANIMAL).map(([id, s]): [string, Sprite] => [`animal ${id}`, s]),
  ...Object.entries(ANIMAL_STEP).map(([id, s]): [string, Sprite] => [`animal ${id} step`, s]),
  ['tree', TREE],
  ['tree fruit', TREE_FRUIT],
  ['barn', BARN],
  ['compost', COMPOST],
  ['hire sign', HIRE_SIGN],
  ['price sign', PRICE_SIGN],
  ['farmhand', FARMHAND],
  ['plot hole', PLOT_HOLE],
  ...HARVEST_FLOUR.map((s, i): [string, Sprite] => [`harvest flour ${i}`, s]),
  ['icon farm', ICON.farm],
]

describe('farm sprites', () => {
  it.each(all)('%s is rectangular and every pixel resolves to a colour', (_, s) => {
    expect(s.rows.length).toBe(s.h)
    for (const row of s.rows) {
      expect(row.length).toBe(s.w)
      for (const ch of row) expect(ch === '.' || (s.pal?.[ch] ?? PAL[ch as keyof typeof PAL]) !== undefined, `char ${ch}`).toBe(true)
    }
  })

  // Frames of one group share a canvas, so only their union has to reach every edge.
  const groups: [string, readonly Sprite[]][] = [
    ...Object.entries(INGREDIENT).map(([id, s]): [string, Sprite[]] => [`ingredient ${id}`, [s]]),
    ...Object.entries(PLANT_STAGES).map(([id, stages]): [string, readonly Sprite[]] => [`plant ${id}`, stages]),
    ...Object.keys(ANIMAL).map((id): [string, Sprite[]] => [`animal ${id}`, [ANIMAL[id as AnimalId], ANIMAL_STEP[id as AnimalId]]]),
    ['tree', [TREE, TREE_FRUIT]],
    ['harvest flour', HARVEST_FLOUR],
    ...([['barn', BARN], ['compost', COMPOST], ['hire sign', HIRE_SIGN], ['price sign', PRICE_SIGN], ['farmhand', FARMHAND], ['plot hole', PLOT_HOLE], ['icon farm', ICON.farm]] as const).map(
      ([n, s]): [string, Sprite[]] => [n, [s]],
    ),
  ]

  it.each(groups)('%s has no empty border rows or columns, so it sits where it is placed', (_, sprites) => {
    const { w, h } = sprites[0]
    const filled = (x: number, y: number) => sprites.some((s) => s.rows[y][x] !== '.')
    const rowFilled = (y: number) => Array.from({ length: w }, (_, x) => x).some((x) => filled(x, y))
    const colFilled = (x: number) => Array.from({ length: h }, (_, y) => y).some((y) => filled(x, y))
    expect([rowFilled(0), rowFilled(h - 1), colFilled(0), colFilled(w - 1)]).toEqual([true, true, true, true])
  })

  it('has an icon for every ingredient, small enough for the pantry board', () => {
    expect(Object.keys(INGREDIENT).sort()).toEqual([...INGREDIENT_IDS].sort())
    for (const s of Object.values(INGREDIENT)) expect(Math.max(s.w, s.h)).toBeLessThanOrEqual(16)
  })

  it('draws four growth stages per crop, all the same size, ripe last', () => {
    expect(Object.keys(PLANT_STAGES).sort()).toEqual([...PLANT_IDS].sort())
    for (const id of PLANT_IDS) {
      const stages = PLANT_STAGES[id]
      expect(stages).toHaveLength(4)
      for (const s of stages) expect([s.w, s.h]).toEqual([stages[0].w, stages[0].h])
      expect(PLANT_RIPE[id]).toBe(stages[3])
    }
  })

  it('keeps the soil line fixed across stages, so a stage swap does not jump', () => {
    for (const id of PLANT_IDS) for (const s of PLANT_STAGES[id]) expect(s.rows[s.h - 1].replaceAll('.', '')).not.toBe('')
  })

  it('draws both walk frames of an animal the same size', () => {
    expect(Object.keys(ANIMAL).sort()).toEqual([...ANIMAL_IDS].sort())
    for (const id of ANIMAL_IDS) expect([ANIMAL_STEP[id].w, ANIMAL_STEP[id].h]).toEqual([ANIMAL[id].w, ANIMAL[id].h])
  })

  it('makes a chicken shorter than a pig and a shrimp the smallest', () => {
    expect(ANIMAL.poultry.h).toBeLessThan(ANIMAL.pork.h)
    expect(ANIMAL.seafood.h).toBeLessThanOrEqual(ANIMAL.poultry.h)
    expect(ANIMAL.seafood.w).toBeLessThan(ANIMAL.pork.w)
  })

  it('draws the fruiting tree the same size as the bare one', () => {
    expect([TREE_FRUIT.w, TREE_FRUIT.h]).toEqual([TREE.w, TREE.h])
  })

  it('draws the flour harvest as six frames of one size', () => {
    expect(HARVEST_FLOUR).toHaveLength(6)
    for (const s of HARVEST_FLOUR) expect([s.w, s.h]).toEqual([HARVEST_FLOUR[0].w, HARVEST_FLOUR[0].h])
  })

  it('picks the growth stage from progress', () => {
    expect(plantStage(0)).toBe(0)
    expect(plantStage(0.149)).toBe(0)
    expect(plantStage(0.15)).toBe(1)
    expect(plantStage(0.499)).toBe(1)
    expect(plantStage(0.5)).toBe(2)
    expect(plantStage(0.999)).toBe(2)
    expect(plantStage(1)).toBe(3)
    expect(plantStage(2)).toBe(3)
  })
})

describe('sprite palettes', () => {
  const s: Sprite = { w: 3, h: 1, rows: ['akz'], pal: { a: 0x123456, k: 0x010203 } }

  it('resolves a sprite colour from its own palette before the shared one', () => {
    expect(spriteRuns(s).map((r) => r.color)).toEqual([0x123456, 0x010203, PAL.z])
  })

  it('still lets a swap override the sprite palette', () => {
    expect(spriteRuns(s, { a: 0xffffff }).map((r) => r.color)).toEqual([0xffffff, 0x010203, PAL.z])
  })
})
