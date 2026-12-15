import { describe, expect, it } from 'vitest'
import { farmLayout } from '../../src/render/farmLayout'
import type { Rect } from '../../src/render/layout'

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe.each([
  [390, 844],
  [430, 932],
])('farmLayout at %i×%i', (w, h) => {
  it('9 plots, 3 pens and 3 objects, none overlapping, all inside the screen above the overlay', () => {
    const L = farmLayout(w, h)
    expect(L.plots).toHaveLength(9)
    const rects = [...Object.values(L.pens), ...L.plots, L.barn, L.compost, L.sign]
    expect(rects).toHaveLength(15)
    for (const r of rects) {
      expect(r.w).toBeGreaterThan(0)
      expect(r.h).toBeGreaterThan(0)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(w)
      expect(r.y + r.h).toBeLessThan(h - 180)
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j]), `${i} vs ${j}`).toBe(false)
  })

  it('puts pens on top, the field in the middle and the buildings below', () => {
    const L = farmLayout(w, h)
    const pensBottom = Math.max(...Object.values(L.pens).map((r) => r.y + r.h))
    const plotsTop = Math.min(...L.plots.map((r) => r.y))
    const plotsBottom = Math.max(...L.plots.map((r) => r.y + r.h))
    expect(pensBottom).toBeLessThanOrEqual(plotsTop)
    for (const r of [L.barn, L.compost, L.sign]) expect(r.y).toBeGreaterThanOrEqual(plotsBottom)
    // Pig pen left, shrimp pond in the middle, chicken coop right.
    expect(L.pens.pork.x).toBeLessThan(L.pens.seafood.x)
    expect(L.pens.seafood.x).toBeLessThan(L.pens.poultry.x)
  })
})
