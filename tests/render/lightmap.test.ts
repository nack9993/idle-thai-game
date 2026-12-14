import { describe, expect, it } from 'vitest'
import { BANDS, bakeLightmap, characterTint, bandAt, LIT_ALPHA, lightAt, NIGHT_ALPHA, NIGHT_RGB, stallLights, TUNGSTEN_RGB } from '../../src/render/lightmap'

const one = [{ x: 10, y: 10, rx: 8, ry: 8, strength: 1 }]

describe('lightAt', () => {
  it('is full at the center and zero outside the radius', () => {
    expect(lightAt(10, 10, one)).toBe(1)
    expect(lightAt(30, 10, one)).toBe(0)
  })

  it('falls off with distance', () => {
    expect(lightAt(12, 10, one)).toBeGreaterThan(lightAt(15, 10, one))
  })

  it('adds overlapping pools without passing 1', () => {
    const two = [...one, { x: 12, y: 10, rx: 8, ry: 8, strength: 0.5 }]
    expect(lightAt(14, 10, two)).toBeGreaterThan(lightAt(14, 10, one))
    expect(lightAt(10, 10, two)).toBeLessThanOrEqual(1)
  })
})

describe('bandAt', () => {
  it('only returns whole bands', () => {
    for (let x = 0; x < 8; x++) for (const l of [0, 0.3, 0.55, 0.9, 1]) expect((bandAt(x, x, l) * BANDS) % 1).toBe(0)
  })

  it('dithers a value on a band edge across both neighbouring bands', () => {
    const seen = new Set<number>()
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) seen.add(bandAt(x, y, 0.625))
    expect([...seen].sort()).toEqual([0.5, 0.75])
  })
})

describe('bakeLightmap', () => {
  it('is full night far away and a faint warm cast under the light', () => {
    const px = bakeLightmap(40, 20, one)
    const at = (x: number, y: number) => Array.from(px.slice((y * 40 + x) * 4, (y * 40 + x) * 4 + 4))
    expect(at(39, 19)).toEqual([...NIGHT_RGB, Math.round(255 * NIGHT_ALPHA)])
    expect(at(9, 9).slice(0, 3)).toEqual([...TUNGSTEN_RGB])
    expect(at(9, 9)[3]).toBeCloseTo(255 * LIT_ALPHA, -0.5)
  })
})

describe('stallLights', () => {
  it('lights every lantern, the counter, sign, queue and banners', () => {
    const lights = stallLights({ cartX: 3, cartY: 60, cartW: 112, cartH: 102, lanterns: [12, 38], lanternY: 29, queueY: 200, banners: [0, 117], bannerY: 40 })
    expect(lights).toHaveLength(2 + 3 + 2)
    expect(lights[0]).toMatchObject({ x: 15, y: 89 })
  })
})

describe('bandAt away from an edge', () => {
  it('stays one flat band', () => {
    const seen = new Set<number>()
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) seen.add(bandAt(x, y, 0.55))
    expect([...seen]).toEqual([0.5])
  })
})

describe('characterTint', () => {
  it('leaves sprites untouched by day', () => {
    expect(characterTint(0, 0)).toBe(0xffffff)
  })

  it('darkens unlit characters at night and keeps lit ones bright and warm', () => {
    const dark = characterTint(0, 1)
    const lit = characterTint(1, 1)
    const ch = (c: number, s: number) => (c >> s) & 0xff
    expect(ch(dark, 16)).toBeLessThan(ch(lit, 16))
    expect(ch(lit, 16)).toBeGreaterThan(ch(lit, 0))
  })
})
