import { describe, expect, it } from 'vitest'
import { VISITOR_PROPS } from '../../src/art/characters'
import { BOOST_IDS } from '../../src/core/boosts'
import { CART_H, frame, queueSlotArt, visitorSpotArt } from '../../src/render/layout'
import { visitorLook } from '../../src/render/visitorLook'

describe('visitorLook', () => {
  it('gives each boost a distinct outfit and prop', () => {
    const looks = BOOST_IDS.map(visitorLook)
    expect(new Set(looks.map((l) => JSON.stringify(l.outfit))).size).toBe(BOOST_IDS.length)
    expect(new Set(looks.map((l) => l.prop)).size).toBe(BOOST_IDS.length)
  })

  it('props are well-formed sprites', () => {
    for (const [id, s] of Object.entries(VISITOR_PROPS)) {
      expect(s.rows.length, id).toBe(s.h)
      for (const r of s.rows) expect(r.length, id).toBe(s.w)
    }
  })
})

describe('visitorSpotArt', () => {
  it('stands on screen, below the cart and above the first queue row', () => {
    for (const [w, h, dpr] of [[390, 844, 3], [375, 667, 2], [360, 640, 2], [1280, 800, 1]]) {
      const f = frame(w, h, dpr)
      const spot = visitorSpotArt(f)
      expect(spot.x).toBeGreaterThan(8)
      expect(spot.x).toBeLessThan(f.artW - 8)
      expect(spot.y).toBeGreaterThan(f.cartY + CART_H)
      expect(spot.y).toBeLessThan(queueSlotArt(0, f).y)
    }
  })
})
