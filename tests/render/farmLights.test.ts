import { describe, expect, it } from 'vitest'
import { farmLamps, wireY } from '../../src/render/farmLights'
import { lightAt } from '../../src/render/lightmap'

// Art-pixel rects shaped like the farm on a 390×844 phone.
const field = { x: 16, y: 94, w: 108, h: 100 }
const pens = [
  { x: 5, y: 44, w: 40, h: 40 },
  { x: 50, y: 44, w: 40, h: 40 },
  { x: 95, y: 44, w: 40, h: 40 },
]
const barn = { x: 12, y: 200, w: 36, h: 32 }

describe('farmLamps', () => {
  const L = farmLamps({ field, pens, barn })

  it('lights the middle of every plot of the 3×3 field', () => {
    for (const fy of [1 / 6, 1 / 2, 5 / 6]) {
      for (const fx of [1 / 6, 1 / 2, 5 / 6]) {
        expect(lightAt(field.x + fx * field.w, field.y + fy * field.h, L.lights)).toBeGreaterThanOrEqual(0.45)
      }
    }
  })

  it('lights every pen it is given', () => {
    for (const p of pens) expect(lightAt(p.x + p.w / 2, p.y + p.h / 2, L.lights)).toBeGreaterThanOrEqual(0.5)
    const two = farmLamps({ field, pens: pens.slice(0, 2), barn })
    expect(two.bulbs.length).toBe(L.bulbs.length - 1)
  })

  it('lights the barn door', () => {
    expect(lightAt(barn.x + barn.w / 2, barn.y + barn.h - 4, L.lights)).toBeGreaterThanOrEqual(0.5)
  })

  it('strings festoon lights along the top and bottom of the field, between four poles', () => {
    expect(L.wires).toHaveLength(2)
    expect(L.poles).toHaveLength(4)
    for (const w of L.wires) {
      // Sags in the middle, not at the poles.
      expect(wireY(w, (w.x0 + w.x1) / 2)).toBeGreaterThan(Math.max(w.y0, w.y1))
      const hung = L.bulbs.filter((b) => b.x > w.x0 && b.x < w.x1 && Math.abs(b.y - Math.round(wireY(w, b.x)) - 1) < 0.5)
      expect(hung.length).toBeGreaterThanOrEqual(4)
    }
  })

  it('keeps every bulb on the screen', () => {
    for (const b of L.bulbs) {
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.y).toBeGreaterThanOrEqual(0)
    }
  })
})
