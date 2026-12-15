import { describe, expect, it } from 'vitest'
import { LANDMARK_ART } from '../../src/art/mapArt'
import { LOCATIONS } from '../../src/core/data'
import { legPoints, MAP_H, MAP_W, nodeAt, pointAlong, signAt } from '../../src/ui/mapLayout'

describe('map layout', () => {
  it('places every location on the map with a landmark sprite', () => {
    LOCATIONS.forEach((loc, i) => {
      const p = nodeAt(i)
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(MAP_W)
      expect(p.y).toBeGreaterThan(0)
      expect(p.y).toBeLessThan(MAP_H)
      expect(LANDMARK_ART[loc.id], loc.id).toBeDefined()
    })
  })

  it('runs the route upward, from the first location to the last', () => {
    for (let i = 1; i < LOCATIONS.length; i++) expect(nodeAt(i).y).toBeLessThan(nodeAt(i - 1).y)
  })

  it('hangs each sign under its landmark', () => {
    LOCATIONS.forEach((loc, i) => {
      const art = LANDMARK_ART[loc.id]
      const sign = signAt(i)
      expect(sign.y, loc.id).toBeGreaterThan(art.y + art.h)
      expect(sign.x, loc.id).toBeGreaterThan(art.x)
      expect(sign.x, loc.id).toBeLessThan(art.x + art.w)
    })
  })

  it('drives each leg along streets: only straight horizontal or vertical moves', () => {
    for (let i = 0; i < LOCATIONS.length - 1; i++) {
      const pts = legPoints(i)
      expect(pts[0]).toEqual(nodeAt(i))
      expect(pts.at(-1)).toEqual(nodeAt(i + 1))
      for (let k = 1; k < pts.length; k++) {
        expect(pts[k].x === pts[k - 1].x || pts[k].y === pts[k - 1].y).toBe(true)
      }
    }
  })

  it('walks a leg from start to end in tenths of a map unit', () => {
    const pts = legPoints(0)
    expect(pointAlong(pts, 0)).toMatchObject(pts[0])
    expect(pointAlong(pts, 1)).toMatchObject(pts.at(-1)!)
    const mid = pointAlong(pts, 0.5)
    expect(Number.isInteger(mid.x * 10) && Number.isInteger(mid.y * 10)).toBe(true)
  })

  it('faces the truck toward where the leg ends', () => {
    for (let i = 0; i < LOCATIONS.length - 1; i++) {
      const want = nodeAt(i + 1).x >= nodeAt(i).x ? 1 : -1
      expect(pointAlong(legPoints(i), 0.3).dir).toBe(want)
    }
  })
})
