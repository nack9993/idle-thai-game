import { describe, expect, it } from 'vitest'
import { LOCATIONS } from '../../src/core/data'
import { CART_H, CART_W, frame, SLOT, slotX } from '../../src/render/layout'
import { type LocationTheme, type Paint, stageOf, THEMES, themeFor } from '../../src/render/themes'

interface Rect {
  x: number
  y: number
  w: number
  h: number
  color: number
  alpha: number
}

/** Narrow phone, common phone, tablet. */
const VIEWS: [number, number, number][] = [[320, 640, 2], [390, 844, 3], [1024, 1366, 2]]

function record(draw: (p: Paint) => void): Rect[] {
  const rects: Rect[] = []
  draw((x, y, w, h, color, alpha = 1) => rects.push({ x, y, w, h, color, alpha }))
  return rects
}

/** Color of the last opaque rect painted over a point. */
function colorAt(rects: Rect[], x: number, y: number): number | undefined {
  let color: number | undefined
  for (const r of rects) if (r.alpha === 1 && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) color = r.color
  return color
}

const luma = (c: number) => 0.299 * ((c >> 16) & 255) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)

const themes = LOCATIONS.map((l) => [l.id, THEMES[l.id]] as [string, LocationTheme])

describe('location themes', () => {
  it('has a look for every location, and clamps like the menus', () => {
    for (const [id, theme] of themes) expect(theme?.id, id).toBe(id)
    expect(themeFor(-1)).toBe(THEMES[LOCATIONS[0].id])
    expect(themeFor(99)).toBe(THEMES[LOCATIONS[LOCATIONS.length - 1].id])
  })

  it.each(themes)('%s: the shop stays inside its footprint, on whole pixels', (_, theme) => {
    for (const r of record((p) => theme.drawShop(p))) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(CART_W)
      expect(r.y + r.h).toBeLessThanOrEqual(CART_H)
      for (const v of [r.x, r.y, r.w, r.h]) expect(Number.isInteger(v)).toBe(true)
    }
  })

  it.each(themes)('%s: the price under each tray sits on a dark enough panel to read', (_, theme) => {
    const rects = record((p) => theme.drawShop(p))
    for (let i = 0; i < 5; i++) {
      const c = colorAt(rects, slotX(i) + SLOT.w / 2, SLOT.trayY + 18)
      expect(c, `slot ${i}`).toBeDefined()
      // Cream and gold labels need a mid-dark ground.
      expect(luma(c!), `slot ${i}`).toBeLessThan(150)
    }
  })

  it.each(themes)('%s: the backdrop covers the whole screen at every size', (_, theme) => {
    for (const [w, h, dpr] of VIEWS) {
      const s = stageOf(frame(w, h, dpr))
      const rects = record((p) => theme.drawBackdrop(p, s))
      for (let y = 0; y < s.H; y += 7) {
        for (let x = 0; x < s.W; x += 7) expect(colorAt(rects, x, y), `${w}x${h} at ${x},${y}`).toBeDefined()
      }
    }
  })

  it.each(themes)('%s: every light and sky patch falls on screen', (_, theme) => {
    for (const [w, h, dpr] of VIEWS) {
      const s = stageOf(frame(w, h, dpr))
      for (const l of theme.lights(s)) {
        expect(l.x).toBeGreaterThanOrEqual(0)
        expect(l.x).toBeLessThanOrEqual(s.W)
        expect(l.y).toBeGreaterThanOrEqual(0)
        expect(l.y).toBeLessThanOrEqual(s.H)
        expect(l.strength).toBeGreaterThan(0)
      }
      for (const k of theme.sky(s)) expect(k.y + k.h).toBeLessThanOrEqual(s.walkEnd)
    }
  })

  it('only the mall is indoors', () => {
    for (const [id, theme] of themes) expect(theme.indoor > 0, id).toBe(id === 'hang')
  })

  it('keeps the home alley cart as it was', () => {
    expect(record((p) => themeFor(0).drawShop(p))).toMatchSnapshot()
  })
})
