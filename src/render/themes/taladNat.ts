import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { SHOP_TALAD_NAT } from '../../art/farmSprites'
import { hash, INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'
import { road } from './soi'
import { TALAD_NAT_STREET as T } from '../../art/streetArt'
import { streetTiles, streetUrls } from './streetTiles'

/** Night market: a canvas tent and a folding table in a parking lot full of other stalls. */
const C = {
  white: 0xf4f6fb,
  lot: 0x5b5660,
  lotDark: 0x4d4852,
  lotLight: 0x6a6570,
  line: 0xe8e4d8,
  kerb: 0xf2b134,
  tube: 0xeaf6ff,
  glow: 0xcfe8ff,
  bulb: 0xffe58a,
  signInk: 0x1f4f8f,
} as const

/** Other vendors' tents behind the shop. */
const TENTS = [0xe0533d, 0xf2b134, 0x47a86b, 0x9a5fc8, 0x2f9e9a] as const

/** Glow along the stall art's fluorescent tube under the canopy. */
const TUBES = [
  { x: 36, y: 27 },
  { x: 76, y: 27 },
]

/** Feet line of the row of tents behind the shop, and where their bulb string hangs. */
function tentRow(s: Stage): { base: number; wire: number } {
  const base = s.walkEnd - 2
  return { base, wire: Math.max(3, base - 30) }
}

function sag(wire: number, x: number): number {
  const t = ((x % 40) - 20) / 20
  return wire + Math.round(4 * (1 - t * t))
}

function bulbString(p: Paint, s: Stage): void {
  const { wire } = tentRow(s)
  for (let x = 4; x < s.W; x += 8) p(x, sag(wire, x) + 1, 1, 2, C.bulb)
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, H, walkEnd } = s
  p(0, 0, W, walkEnd + 2, C.lotDark)
  for (let i = 0; i < (W * walkEnd) / 50; i++) {
    const r = hash(i + 313)
    p(r % W, (r >>> 12) % Math.max(1, walkEnd), 1, 1, C.lot)
  }

  // A row of other stalls: striped peaked canopies over tables of goods.
  const { base } = tentRow(s)
  for (let i = 0, x = -10; x < W; i++, x += 30) {
    const col = TENTS[hash(i + 17) % TENTS.length]
    const top = base - 22
    // Peak.
    for (let k = 0; k < 4; k++) p(x + 13 - k * 3, top - 4 + k, 2 + k * 6, 1, k === 0 ? INK : col)
    p(x, top, 28, 7, INK)
    for (let k = 0; k < 7; k++) {
      p(x + 1 + k * 4, top + 1, 2, 5, col)
      if (k < 6) p(x + 3 + k * 4, top + 1, 2, 5, C.white)
    }
    // Legs, table and goods.
    p(x + 1, top + 7, 1, base - top - 7, INK)
    p(x + 26, top + 7, 1, base - top - 7, INK)
    p(x + 3, base - 8, 22, 2, INK)
    p(x + 3, base - 6, 22, 4, col, 0.55)
    for (let k = 0; k < 5; k++) {
      const r = hash(i * 7 + k)
      p(x + 5 + k * 4, base - 10, 3, 2, TENTS[r % TENTS.length])
    }
  }

  drawWire(p, s)

  // Painted kerb along the lot edge, then the lot the queue stands in.
  p(0, walkEnd, W, 1, INK)
  for (let x = 0; x < W; x += 8) p(x, walkEnd + 1, 4, 2, C.kerb)
  for (let x = 4; x < W; x += 8) p(x, walkEnd + 1, 4, 2, C.line)
  road(
    p,
    s,
    { road: C.lot, dark: C.lotDark, light: C.lotLight, lane: null, curb: C.kerb, curbShade: INK, walk: C.lotDark, walkLine: C.lot },
    walkEnd + 3,
  )
  // Parking bays: a long line with ticks, near the shop and between the queue's rows.
  for (const y of bayYs(s)) {
    if (y >= H - 16) continue
    p(0, y, W, 1, C.line)
    for (let x = 6; x < W; x += 26) p(x, y + 1, 1, 6, C.line)
  }

  cartShadow(p, s)
}

/** Parking-bay lines: one just in front of the shop, one between the queue's first two rows. */
function bayYs(s: Stage): number[] {
  return [s.cartY + CART_H + 2, Math.round((s.row0 + s.row1) / 2) - 8]
}

/** A string of bulbs sagging across the lot. */
function drawWire(p: Paint, s: Stage): void {
  const { wire } = tentRow(s)
  for (let x = 0; x < s.W; x++) p(x, sag(wire, x), 1, 1, INK)
  bulbString(p, s)
}

function cartShadow(p: Paint, s: Stage): void {
  p(s.cartX + 4, s.cartY + CART_H - 6, CART_W - 4, 6, INK, 0.25)
}

/** Over the street art: the bulb string and the shop's shadow. */
function drawOver(p: Paint, s: Stage): void {
  drawWire(p, s)
  cartShadow(p, s)
}

/** Rows of plain lot under the stalls in the art, hidden under the kerb strip. */
const WALK_TRIM = 41

/** The stall's back: sign, canopy, tube light and the tarp wall the vendor stands against. */
function drawShop(p: Paint): void {
  paintArt(p, SHOP_TALAD_NAT, 0, SHOP_COUNTER_TOP)
}

/** The folding table with its checked cloth, the crates under it and the legs, in front of the vendor. */
function drawShopFront(p: Paint): void {
  paintArt(p, SHOP_TALAD_NAT, SHOP_COUNTER_TOP, CART_H)
}

function lights(s: Stage): Light[] {
  const { wire } = tentRow(s)
  const out = shopLights(s, TUBES, { cartW: CART_W, cartH: CART_H, bulbRx: 40, bulbRy: 30 })
  // The bulb string over the lot, one pool every few bulbs.
  for (let x = 12; x < s.W; x += 24) out.push({ x, y: wire + 6, rx: 14, ry: 16, strength: 0.45 })
  return out
}

export const taladNat: LocationTheme = {
  id: 'talad-nat',
  drawShop,
  drawShopFront,
  traysInArt: true,
  drawBackdrop,
  tiles: {
    urls: streetUrls(T),
    // The bay line's paint is its strip's bottom 3 rows; ticks rise from it.
    place: (s) => streetTiles(s, T, { laneYs: bayYs(s).filter((y) => y < s.H - 16).map((y) => y + 2), walkTrim: WALK_TRIM }),
    drawOver,
  },
  lights,
  drawNight: bulbString,
  glowSpots: TUBES,
  glowColor: C.glow,
  bulbColor: C.tube,
  signInk: C.signInk,
  indoor: 0,
  sky: () => [],
}
