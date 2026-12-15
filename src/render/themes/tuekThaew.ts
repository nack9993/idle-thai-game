import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { SHOP_TUEK_THAEW } from '../../art/farmSprites'
import { hash, INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'
import { road } from './soi'
import { TUEK_THAEW_STREET as T } from '../../art/streetArt'
import { repeatsX, streetTiles, streetUrls, walkTop } from './streetTiles'

/** Shophouse: the ground floor of a row house, shutters folded back, under a sky of tangled wires. */
const C = {
  facadeA: 0xd9c7a0,
  facadeB: 0xa9b8a6,
  facadeShade: 0x8f8775,
  glass: 0x5d6f7a,
  shutter: 0x8d949b,
  shutterDark: 0x6b7177,
  concrete: 0xbdb6ab,
  concreteDark: 0x9f978b,
  wire: 0x2a2230,
  ac: 0xe6e6e0,
  gold: 0xf2c14e,
  road: 0x7f7b78,
  roadDark: 0x6f6b68,
  roadLight: 0x8d8986,
  patch: 0x67635f,
  lane: 0xf2d16b,
  bulb: 0xffe58a,
  glow: 0xffd56a,
} as const

/** The shop art's two bare bulbs hanging from the lintel. */
const BULBS = [
  { x: 28, y: 29 },
  { x: 84, y: 29 },
]

const UNIT = 44

/** The upper windows in the shophouse art, tile pixels: one per house. */
const ART_WINDOWS = [
  { x: 7, y: 8, w: 43, h: 18 },
  { x: 64, y: 9, w: 43, h: 17 },
  { x: 122, y: 7, w: 43, h: 18 },
]

/** The art's upper windows that are lit at night (most of them), world pixels. */
function windows(s: Stage): { x: number; y: number; w: number; h: number }[] {
  const top = walkTop(s, T)
  const out: { x: number; y: number; w: number; h: number }[] = []
  for (const base of repeatsX(s, T.walk.w)) {
    ART_WINDOWS.forEach((w, i) => {
      const y = top + w.y
      if (y + w.h > 0 && hash(base * 3 + i + 5) % 3 !== 0) out.push({ x: base + w.x, y, w: w.w, h: w.h })
    })
  }
  return out
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, walkEnd } = s

  // A row of shophouses, one unit every UNIT px.
  for (let i = 0, x = -6; x < W; i++, x += UNIT) {
    const face = i % 2 ? C.facadeB : C.facadeA
    p(x, 0, UNIT, walkEnd, face)
    p(x, 0, 2, walkEnd, C.facadeShade)
    // Floor band and upper windows with grilles.
    const floor = walkEnd - 28
    p(x, floor, UNIT, 2, C.facadeShade)
    const wy = walkEnd - 46
    for (const wx of [x + 8, x + 26]) {
      if (wy + 14 < 0) continue
      p(wx, wy, 12, 14, INK)
      p(wx + 1, wy + 1, 10, 12, C.glass)
      for (let k = 2; k < 11; k += 3) p(wx + k, wy + 1, 1, 12, INK, 0.6)
    }
    // An air conditioner hanging off every other unit.
    if (hash(i + 99) % 2 === 0 && wy + 20 > 0) {
      p(x + 30, wy + 16, 10, 7, INK)
      p(x + 31, wy + 17, 8, 5, C.ac)
      p(x + 32, wy + 19, 6, 1, C.concreteDark)
    }
    // Ground floor: folding steel shutter, half drawn.
    const gate = floor + 2
    p(x + 4, gate, UNIT - 6, walkEnd - gate, C.shutterDark)
    for (let y = gate; y < walkEnd - 8; y += 2) p(x + 4, y, UNIT - 6, 1, C.shutter)
  }

  // Tangled wires sagging between poles.
  const poles = [8, 8 + 76, 8 + 152].filter((x) => x < W)
  for (const x of poles) {
    p(x, 0, 3, walkEnd, INK)
    p(x + 1, 0, 1, walkEnd, C.concrete)
  }
  for (let k = 0; k < 4; k++) {
    const base = Math.max(1, walkEnd - 58) + k * 3
    for (let x = 0; x < W; x++) {
      const t = ((x + k * 9) % 76) / 76 - 0.5
      p(x, base + Math.round((3 + k) * (1 - 4 * t * t)), 1, 1, C.wire)
    }
  }

  // Concrete sidewalk edge and gutter, then a patched road.
  p(0, walkEnd, W, 2, C.concrete)
  p(0, walkEnd + 2, W, 1, C.concreteDark)
  p(0, walkEnd + 3, W, 3, 0x4a4550)
  for (let x = 2; x < W; x += 6) p(x, walkEnd + 3, 3, 1, C.concreteDark)
  road(
    p,
    s,
    { road: C.road, dark: C.roadDark, light: C.roadLight, lane: C.lane, curb: C.concrete, curbShade: C.concreteDark, walk: C.concrete, walkLine: C.concreteDark },
    walkEnd + 6,
  )
  for (let i = 0; i < 6; i++) {
    const r = hash(i + 4242)
    const y = walkEnd + 10 + ((r >>> 8) % Math.max(1, s.H - 30 - walkEnd))
    p(r % W, y, 8 + (r % 9), 4 + (r % 3), C.patch)
  }

  cartShadow(p, s)
}

function cartShadow(p: Paint, s: Stage): void {
  p(s.cartX + 4, s.cartY + CART_H - 6, CART_W - 4, 6, INK, 0.22)
}

/** Lane lines (their strip's bottom row): level with the cart's counter, and between the queue's rows. */
function laneYs(s: Stage): number[] {
  return [s.cartY + CART_H - 22, Math.round((s.row0 + s.row1) / 2) - 8].map((y) => y + T.lane.h - 1)
}

function drawShop(p: Paint): void {
  paintArt(p, SHOP_TUEK_THAEW, 0, SHOP_COUNTER_TOP)
}

function drawShopFront(p: Paint): void {
  paintArt(p, SHOP_TUEK_THAEW, SHOP_COUNTER_TOP, CART_H)
}

function lights(s: Stage): Light[] {
  return [
    ...shopLights(s, BULBS, { cartW: CART_W, cartH: CART_H, bulbRx: 38 }),
    // Lit rooms upstairs.
    ...windows(s)
      .map((w) => ({ x: w.x + w.w / 2, y: w.y + w.h / 2, rx: 24, ry: 14, strength: 0.4 }))
      .filter((l) => l.x >= 0 && l.x <= s.W && l.y >= 0),
  ]
}

export const tuekThaew: LocationTheme = {
  id: 'tuek-thaew',
  drawShop,
  drawShopFront,
  traysInArt: true,
  drawBackdrop,
  tiles: { urls: streetUrls(T), place: (s) => streetTiles(s, T, { laneYs: laneYs(s) }), drawOver: cartShadow },
  lights,
  // Lit rooms upstairs: a warm wash over the art's windows, its grilles still showing.
  drawNight: (p, s) => {
    for (const w of windows(s)) p(w.x + 1, w.y + 1, w.w - 2, w.h - 2, 0xffd58a, 0.55)
  },
  glowSpots: BULBS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.gold,
  indoor: 0,
  sky: () => [],
}
