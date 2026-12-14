import { describe, expect, it } from 'vitest'
import { BOTTOM_HUD, frame, queueSlot, stationRect, TOP_HUD } from '../../src/render/layout'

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

  it('keeps all five stations inside the view, below the top HUD and above the queue', () => {
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(TOP_HUD)
      expect(r.x + r.w).toBeLessThanOrEqual(W)
      expect(r.y + r.h).toBeLessThanOrEqual(H * 0.6)
    }
  })

  it('never overlaps two stations', () => {
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i]
        const b = rects[j]
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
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
      expect(p.y).toBeLessThanOrEqual(H - BOTTOM_HUD)
    }
  })
})
