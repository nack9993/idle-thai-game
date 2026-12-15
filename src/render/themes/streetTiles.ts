import type { StreetSet } from '../../art/streetArt'
import { CART_H, CART_W } from '../layout'
import type { BackdropTile, Stage } from './paint'

export interface StreetLayout {
  /** Feet line of each lane strip's paint (its bottom row sits here). */
  laneYs: number[]
  /** Rows at the bottom of the far-sidewalk tile that the curb covers: plain ground below the art. */
  walkTrim?: number
}

/** Where every tile starts repeating: on the cart, so the far side sits the same way behind it on every screen. */
export function tileOriginX(s: Stage): number {
  return s.cartX + Math.round(CART_W / 2)
}

/** Top of the far-sidewalk art, world pixels: it ends on walkEnd, less the rows the curb hides. */
export function walkTop(s: Stage, t: StreetSet, walkTrim = 0): number {
  return s.walkEnd - (t.walk.h - walkTrim)
}

/** Left edges of each repeat of a tile `period` wide that touches the stage. */
export function repeatsX(s: Stage, period: number): number[] {
  const out: number[] = []
  for (let x = (tileOriginX(s) % period) - period; x < s.W; x += period) out.push(x)
  return out
}

/** All of a location's tiles. */
export function streetUrls(t: StreetSet): string[] {
  return Object.values(t).map((x) => x.url)
}

/**
 * The street art in bands, top to bottom: far sidewalk ending on walkEnd, the curb strip,
 * road down to the near sidewalk at the bottom, lane strips over the road, and one manhole
 * right of the cart when there is room clear of the queue.
 */
export function streetTiles(s: Stage, t: StreetSet, l: StreetLayout): BackdropTile[] {
  const { W, H, walkEnd, cartX, cartY } = s
  const nearY = H - t.near.h
  const roadY = walkEnd + t.curb.h
  const ox = tileOriginX(s)
  const tiles: BackdropTile[] = [
    { url: t.walk.url, x: 0, y: 0, w: W, h: walkEnd, offsetX: ox, offsetY: walkTop(s, t, l.walkTrim) },
    { url: t.road.url, x: 0, y: roadY, w: W, h: Math.max(0, nearY - roadY), offsetX: ox },
    { url: t.curb.url, x: 0, y: walkEnd, w: W, h: Math.min(t.curb.h, nearY - walkEnd), offsetX: ox },
    { url: t.near.url, x: 0, y: nearY, w: W, h: t.near.h, offsetX: ox },
    ...l.laneYs
      .filter((y) => y < nearY)
      .map((y) => ({ url: t.lane.url, x: 0, y: y - t.lane.h + 1, w: W, h: t.lane.h, offsetX: ox })),
  ]
  const m = t.manhole
  const mx = cartX + CART_W + 24
  if (m && mx + m.w <= W) tiles.push({ url: m.url, x: mx, y: cartY + CART_H + 6, w: m.w, h: m.h })
  return tiles
}
