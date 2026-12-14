import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { hash, INK, type LocationTheme, type Paint, type Stage, shopLights } from './paint'
import { road, roofSign } from './soi'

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
  tile: 0x3f8a6a,
  tileLight: 0x5fa886,
  backTile: 0xcfe0d4,
  steel: 0xb7bcc2,
  steelDark: 0x5f676e,
  wood: 0x6e3f22,
  gold: 0xf2c14e,
  road: 0x7f7b78,
  roadDark: 0x6f6b68,
  roadLight: 0x8d8986,
  patch: 0x67635f,
  lane: 0xf2d16b,
  bulb: 0xffe58a,
  glow: 0xffd56a,
  chicken: 0xf0c27a,
} as const

/** Bare bulbs on flex hanging from the lintel. */
const BULBS = [
  { x: 28, y: 29 },
  { x: 84, y: 29 },
]

const UNIT = 44

/** Where the shophouse row's upper windows are, for their night light. */
function windows(s: Stage): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = []
  for (let i = 0, x = -6; x < s.W; i++, x += UNIT) {
    const y = s.walkEnd - 46
    if (y > 2 && hash(i + 5) % 3 !== 0) out.push({ x: x + UNIT / 2, y })
  }
  return out
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, walkEnd, cartX, cartY } = s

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

  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.22)
}

function drawShop(p: Paint): void {
  // Back wall: pale green tiles.
  p(6, 20, 100, 31, C.backTile)
  for (let x = 8; x < 106; x += 6) p(x, 25, 1, 26, C.facadeB, 0.6)
  for (let y = 29; y < 51; y += 6) p(6, y, 100, 1, C.facadeB, 0.6)
  // Soup pot (left) and a glass case of chicken (right).
  p(10, 36, 20, 14, INK)
  p(11, 37, 18, 13, C.steel)
  p(11, 37, 18, 2, C.steelDark)
  p(78, 33, 26, 17, INK)
  p(79, 34, 24, 15, 0xcfe6ee)
  p(79, 34, 24, 1, C.steel)
  for (const x of [82, 90, 98]) {
    p(x, 35, 1, 2, INK)
    p(x - 2, 37, 5, 5, C.chicken)
    p(x - 1, 42, 3, 1, 0xc8904a)
  }
  p(80, 35, 1, 13, 0xffffff, 0.5)

  // Folded steel gates at either side of the opening.
  for (const x of [6, 98]) {
    p(x, 25, 8, 65, INK)
    for (let k = 0; k < 4; k++) p(x + 1 + k * 2, 25, 1, 65, k % 2 ? C.shutter : C.shutterDark)
  }

  // Concrete pillars of the unit.
  for (const x of [0, 105]) {
    p(x, 10, 7, 92, INK)
    p(x + 1, 10, 5, 92, C.concrete)
    p(x + 1, 10, 1, 92, 0xd6d0c6)
  }

  // Lintel with a ventilation block band.
  p(1, 11, 110, 14, INK)
  p(2, 12, 108, 3, C.concrete)
  p(2, 15, 108, 9, C.concreteDark)
  for (let x = 4; x < 108; x += 6) {
    p(x, 16, 4, 7, C.concrete)
    p(x + 1, 17, 2, 2, INK, 0.7)
    p(x + 1, 20, 2, 2, INK, 0.7)
  }

  // Old wooden sign board with gold trim.
  roofSign(p, C.wood, C.gold)
  p(21, 1, 70, 1, C.gold)

  // Bare bulbs on flex.
  for (const b of BULBS) {
    p(b.x, 25, 1, b.y - 27, INK)
    p(b.x - 1, b.y - 2, 3, 4, INK)
    p(b.x, b.y - 1, 1, 2, C.bulb)
  }

  // Stainless counter.
  p(1, 49, 110, 5, INK)
  p(2, 50, 108, 2, 0xe3e7ea)
  p(2, 52, 108, 1, C.steel)
  p(1, 53, 110, 24, INK)
  p(2, 54, 108, 22, C.steelDark)
  for (let x = 2; x < 110; x += 27) p(x, 54, 1, 22, C.steel, 0.5)

  // Green tiled step and the threshold.
  p(1, 76, 110, 14, INK)
  for (let y = 77; y < 89; y += 4) {
    for (let x = 2; x < 110; x += 4) p(x, y, 4, 4, ((x + y) >> 2) % 2 ? C.tile : C.tileLight)
  }
  p(1, 89, 110, 2, C.concreteDark)
  p(1, 91, 110, 9, C.concrete)
  p(1, 91, 110, 1, 0xd6d0c6)
  p(1, 100, 110, 2, INK)
}

function lights(s: Stage): Light[] {
  return [
    ...shopLights(s, BULBS, { cartW: CART_W, cartH: CART_H, bulbRx: 38 }),
    // Lit rooms upstairs.
    ...windows(s).map((w) => ({ x: w.x, y: w.y + 7, rx: 16, ry: 12, strength: 0.4 })),
  ]
}

export const tuekThaew: LocationTheme = {
  id: 'tuek-thaew',
  drawShop,
  drawBackdrop,
  lights,
  // Lit rooms upstairs.
  drawNight: (p, s) => {
    for (const w of windows(s)) {
      for (const wx of [w.x - 14, w.x + 4]) p(wx + 1, w.y + 1, 10, 12, 0xffd58a, 0.85)
    }
  },
  glowSpots: BULBS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.gold,
  indoor: 0,
  sky: () => [],
}
