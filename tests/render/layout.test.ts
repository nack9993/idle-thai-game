import { describe, expect, it } from 'vitest'
import { aisleY, BOTTOM_HUD, frame, queueSlot, queueSlotArt, stationRect, TOP_HUD, uiZoom } from '../../src/render/layout'

const SCREENS: [string, number, number, number][] = [
  ['iPhone 14', 390, 844, 3],
  ['iPhone SE', 375, 667, 2],
  ['small Android', 360, 640, 2],
  ['desktop', 1280, 800, 1],
]

describe.each(SCREENS)('layout on %s', (_, W, H, dpr) => {
  const rects = [0, 1, 2, 3, 4].map((i) => stationRect(i, W, H, dpr))

  it('scales art by whole device pixels', () => {
    const { px } = frame(W, H, dpr)
    expect(Number.isInteger(px * dpr)).toBe(true)
  })

  it('zooms out on phones and not on desktop', () => {
    const { px } = frame(W, H, dpr)
    const fit = Math.floor(Math.min(W / 118, H / 250) * dpr) / dpr
    // Phones zoom out as far as the station tap size allows; small screens may have no room to.
    if (Math.min(W, H) < 600) expect(px).toBeLessThanOrEqual(fit)
    else expect(px).toBe(fit)
  })

  it('keeps all five stations inside the view, below the top HUD and above the queue', () => {
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(TOP_HUD * uiZoom(W, H))
      expect(r.x + r.w).toBeLessThanOrEqual(W)
      expect(r.y + r.h).toBeLessThanOrEqual(H * 0.6)
    }
  })

  it('never overlaps two stations', () => {
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        // Neighbours share an edge; allow for float error there.
        const e = 1e-6
        const overlap = a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.h - e && b.y < a.y + a.h - e
        expect(overlap, `${i} vs ${j}`).toBe(false)
      }
    }
  })

  it('gives stations a comfortable touch size', () => {
    for (const r of rects) expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(44)
  })

  it('keeps queue slots 0..9 below the cart and above the bottom HUD', () => {
    const cartBottom = Math.max(...rects.map((r) => r.y + r.h))
    for (let i = 0; i < 10; i++) {
      const p = queueSlot(i, W, H, dpr)
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(W)
      expect(p.y).toBeGreaterThan(cartBottom)
      expect(p.y).toBeLessThanOrEqual(H - BOTTOM_HUD * uiZoom(W, H))
    }
  })
})

it('zooms an iPhone 14 out from the largest fit', () => {
  expect(frame(390, 844, 3).px).toBeLessThan(8 / 3)
})

describe('queue line', () => {
  const W = 390, H = 844, dpr = 3
  const at = (i: number) => queueSlot(i, W, H, dpr)

  it('puts first in line at the front-left and runs the front row left to right', () => {
    for (let i = 1; i < 5; i++) {
      expect(at(i).x).toBeGreaterThan(at(i - 1).x)
      expect(at(i).y).toBe(at(0).y)
    }
  })

  it('snakes back right to left, so stepping forward never crosses the row', () => {
    expect(at(5).y).toBeGreaterThan(at(4).y)
    expect(Math.abs(at(5).x - at(4).x)).toBeLessThan(at(1).x - at(0).x)
    for (let i = 6; i < 10; i++) expect(at(i).x).toBeLessThan(at(i - 1).x)
  })
})

describe.each(SCREENS)('aisle on %s', (_, W, H, dpr) => {
  const f = frame(W, H, dpr)
  const row0 = queueSlotArt(0, f).y
  const row1 = queueSlotArt(5, f).y

  // People walking in or out use the aisle, so it must not be a row anyone queues on.
  it('runs between the two queue rows, clear of both', () => {
    const y = aisleY(f)
    expect(y).toBeGreaterThanOrEqual(row0 + 8)
    expect(y).toBeLessThanOrEqual(row1 - 8)
  })
})
