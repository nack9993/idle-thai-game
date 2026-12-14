import { describe, expect, it } from 'vitest'
import { queueSlot, stationRect } from '../../src/render/layout'

const W = 390
const H = 844

describe('layout', () => {
  const rects = [0, 1, 2, 3, 4].map((i) => stationRect(i, W, H))

  it('keeps all five stations inside the view and in the top 45%', () => {
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(W)
      expect(r.y + r.h).toBeLessThanOrEqual(H * 0.45)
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

  it('keeps queue slots 0..9 inside the bottom 40%', () => {
    for (let i = 0; i < 10; i++) {
      const p = queueSlot(i, W, H)
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(W)
      expect(p.y).toBeGreaterThanOrEqual(H * 0.6)
      expect(p.y).toBeLessThan(H)
    }
  })
})
