import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { hash, INK, type LocationTheme, type Paint, type Stage, shopLights } from './paint'
import { awning, road, roofSign } from './soi'

/** Night market: a canvas tent and a folding table in a parking lot full of other stalls. */
const C = {
  canopy: 0x3f7fd0,
  canopyDark: 0x2c5fa3,
  white: 0xf4f6fb,
  lot: 0x5b5660,
  lotDark: 0x4d4852,
  lotLight: 0x6a6570,
  line: 0xe8e4d8,
  kerb: 0xf2b134,
  tarp: 0xdbe6f2,
  steel: 0xb7bcc2,
  steelDark: 0x6b7076,
  cloth: 0xd9473b,
  under: 0x3b3540,
  crate: 0x2f6fb8,
  crateDark: 0x234f86,
  cooler: 0xf6f3ea,
  gas: 0xd9473b,
  tube: 0xeaf6ff,
  glow: 0xcfe8ff,
  bulb: 0xffe58a,
  signInk: 0x1f4f8f,
} as const

/** Other vendors' tents behind the shop. */
const TENTS = [0xe0533d, 0xf2b134, 0x47a86b, 0x9a5fc8, 0x2f9e9a] as const

/** Two fluorescent tubes under the canopy. */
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
  const { W, H, walkEnd, cartX, cartY } = s
  p(0, 0, W, walkEnd + 2, C.lotDark)
  for (let i = 0; i < (W * walkEnd) / 50; i++) {
    const r = hash(i + 313)
    p(r % W, (r >>> 12) % Math.max(1, walkEnd), 1, 1, C.lot)
  }

  // A row of other stalls: striped peaked canopies over tables of goods.
  const { base, wire } = tentRow(s)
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

  // A string of bulbs sagging across the lot.
  for (let x = 0; x < W; x++) p(x, sag(wire, x), 1, 1, INK)
  bulbString(p, s)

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
  for (const y of [cartY + CART_H + 2, Math.round((s.row0 + s.row1) / 2) - 8]) {
    if (y >= H - 16) continue
    p(0, y, W, 1, C.line)
    for (let x = 6; x < W; x += 26) p(x, y + 1, 1, 6, C.line)
  }

  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.25)
}

function drawShop(p: Paint): void {
  // Back tarp of the tent.
  p(6, 20, 100, 31, C.tarp)
  for (let x = 10; x < 104; x += 12) p(x, 25, 1, 26, C.steel, 0.5)
  // Cooler box (left), crates of stock (middle), gas tank (right).
  p(9, 37, 18, 13, INK)
  p(10, 40, 16, 10, C.cooler)
  p(10, 38, 16, 2, C.canopy)
  p(16, 43, 4, 1, C.steel)
  p(44, 42, 22, 8, INK)
  p(45, 43, 20, 7, C.crate)
  for (let x = 47; x < 64; x += 4) p(x, 44, 2, 5, C.crateDark)
  p(88, 36, 12, 14, INK)
  p(89, 38, 10, 12, C.gas)
  p(91, 36, 6, 2, C.steelDark)
  p(90, 40, 2, 7, C.white, 0.35)

  // Steel tent legs reach the ground.
  for (const x of [3, 106]) {
    p(x, 10, 3, 92, INK)
    p(x + 1, 10, 1, 92, C.steel)
  }

  awning(p, [C.canopy, C.white])
  // Vinyl banner tied to the frame.
  roofSign(p, C.white, C.canopy, C.steelDark)
  for (const x of [22, 89]) p(x, 2, 1, 1, C.steelDark)

  // Fluorescent tubes hanging under the canopy.
  for (const t of TUBES) {
    p(t.x - 6, t.y - 3, 1, 2, INK)
    p(t.x + 6, t.y - 3, 1, 2, INK)
    p(t.x - 8, t.y - 1, 17, 3, INK)
    p(t.x - 7, t.y, 15, 1, C.tube)
  }

  // Folding table under a checked cloth.
  p(1, 49, 110, 5, INK)
  p(2, 50, 108, 3, C.white)
  p(1, 53, 110, 15, INK)
  for (let y = 54; y < 67; y += 3) {
    for (let x = 2; x < 110; x += 3) p(x, y, 3, 3, ((x + y) / 3) % 2 < 1 ? C.cloth : C.white)
  }
  p(2, 66, 108, 1, INK, 0.3)
  // Shade under the table, where the price tags read.
  p(2, 67, 108, 11, C.under)
  // Crates and a styrofoam box under the table, legs to the ground.
  p(10, 78, 22, 14, INK)
  p(11, 79, 20, 13, C.crate)
  for (let x = 13; x < 30; x += 4) p(x, 81, 2, 9, C.crateDark)
  p(70, 82, 26, 10, INK)
  p(71, 83, 24, 9, C.cooler)
  for (const x of [8, 102]) {
    p(x, 67, 2, 33, INK)
    p(x, 67, 1, 33, C.steelDark)
  }
  p(6, 99, 6, 2, INK)
  p(100, 99, 6, 2, INK)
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
  drawBackdrop,
  lights,
  drawNight: bulbString,
  glowSpots: TUBES,
  glowColor: C.glow,
  bulbColor: C.tube,
  signInk: C.signInk,
  indoor: 0,
  sky: () => [],
}
