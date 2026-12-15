import { type Sprite, spriteRuns } from '../../art/pixels'
import { CART_W } from '../layout'
import type { Light } from '../lightmap'

/**
 * Location themes draw with plain filled rectangles through this callback, so the same
 * art runs in the Pixi scene, the Canvas 2D preview page and the tests.
 */
export type Paint = (x: number, y: number, w: number, h: number, color: number, alpha?: number) => void

/** Outline color shared by every piece of art. */
export const INK = 0x3a2420

/** Where the backdrop's bands fall, in world art pixels. */
export interface Stage {
  /** Scene size, whole art pixels. */
  W: number
  H: number
  cartX: number
  cartY: number
  /** Bottom of the strip behind the shop; the shop stands on this line. */
  walkEnd: number
  /** Feet line of the queue's first and second rows. */
  row0: number
  row1: number
}

/** A bulb on the shop that flickers above the night tint, cart-relative. */
export interface GlowSpot {
  x: number
  y: number
}

/** A repeating art tile filling a box of the backdrop, world art pixels. */
export interface BackdropTile {
  url: string
  x: number
  y: number
  w: number
  h: number
  /** Where the tile's top-left corner falls, relative to the box: lines a band's art up to its edge. */
  offsetX?: number
  offsetY?: number
}

/** Image tiles that stand in for drawBackdrop once their textures have loaded. */
export interface BackdropTiles {
  urls: readonly string[]
  place(s: Stage): BackdropTile[]
  /** Painted over the tiles: banners, the cart's shadow. */
  drawOver(p: Paint, s: Stage): void
}

export interface LocationTheme {
  id: string
  /** The shop, cart-relative, inside CART_W × CART_H. */
  drawShop(p: Paint): void
  /** The shop's counter, painted over the vendor (whose sprite stops at the counter line). */
  drawShopFront?(p: Paint): void
  /** The counter art has its own tray slots, so the scene draws no trays over them. */
  traysInArt?: boolean
  /** How far the shop's roof reaches past either side of CART_W. */
  eaves?: number
  /** Everything around the shop, world art pixels, edge to edge. */
  drawBackdrop(p: Paint, s: Stage): void
  /** Image art for the backdrop; drawBackdrop is the fallback until it loads. */
  tiles?: BackdropTiles
  /** Where light falls at night, world art pixels. */
  lights(s: Stage): Light[]
  glowSpots: readonly GlowSpot[]
  glowColor: number
  bulbColor: number
  /** Color of the shop name on the roof sign. */
  signInk: number
  /** 0 outdoors; above 0 the place is lit inside and darkens only this much less at night. */
  indoor: number
  /** Lamps, neon and lit windows that shine full-bright over the night tint as it gets dark. */
  drawNight?(p: Paint, s: Stage): void
  /** Patches that show the sky through a window: they darken fully at night even indoors. */
  sky(s: Stage): { x: number; y: number; w: number; h: number }[]
}

export function hash(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return (x ^ (x >>> 16)) >>> 0
}

/** A spoked wheel centred on (wx, wy). */
export function wheel(p: Paint, wx: number, wy: number, R: number, rim: number): void {
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y)
      if (d > R + 0.4) continue
      if (d > R - 0.8) p(wx + x, wy + y, 1, 1, INK)
      else if (d > R - 2.2) p(wx + x, wy + y, 1, 1, rim)
      else if (x === 0 || y === 0 || Math.abs(x) === Math.abs(y) || d < 1.5) p(wx + x, wy + y, 1, 1, INK)
    }
  }
}

/** The usual stall light: bulbs, the counter, the sign and the spill toward the queue. */
export function shopLights(
  s: Stage,
  bulbs: readonly GlowSpot[],
  o: { cartW: number; cartH: number; bulbRx?: number; bulbRy?: number; bulbStrength?: number },
): Light[] {
  const mid = s.cartX + o.cartW / 2
  const queueY = Math.round((s.row0 + s.row1) / 2)
  return [
    ...bulbs.map((b) => ({
      x: s.cartX + b.x,
      y: s.cartY + b.y,
      rx: o.bulbRx ?? 34,
      ry: o.bulbRy ?? 30,
      strength: o.bulbStrength ?? 1,
    })),
    { x: mid, y: s.cartY + 58, rx: o.cartW * 0.8, ry: 52, strength: 0.9 },
    { x: mid, y: s.cartY + 4, rx: 58, ry: 18, strength: 0.7 },
    { x: mid, y: s.cartY + o.cartH - 6, rx: o.cartW * 1.05, ry: queueY - (s.cartY + o.cartH) + 60, strength: 0.6 },
  ]
}

/** Where a shop's art sits: shop art has a 1px outline added around a CART_W x CART_H body, so by default it is drawn one pixel up and left. */
export interface ArtPlacement {
  dx?: number
  dy?: number
  /** How far the art may reach past either side of the footprint, as roof eaves do. */
  overhang?: number
}

/** First row of the counter top in shop art: rows above it stand behind the vendor, rows from it in front. */
export const SHOP_COUNTER_TOP = 50

/** Paints cart rows [from, to) of imported shop art, clipped to the cart's footprint widened by its overhang. */
export function paintArt(p: Paint, s: Sprite, from: number, to: number, at: ArtPlacement = {}): void {
  const { dx = -1, dy = -1, overhang = 0 } = at
  for (const r of spriteRuns(s)) {
    const y = r.y + dy
    const x0 = Math.max(-overhang, r.x + dx)
    const x1 = Math.min(CART_W + overhang, r.x + dx + r.len)
    if (y >= from && y < to && x1 > x0) p(x0, y, x1 - x0, 1, r.color)
  }
}
