import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { hash, INK, type LocationTheme, type Paint, type Stage, shopLights } from './paint'
import { road, roofSign } from './soi'

/** Yaowarat: a red-lacquer shopfront under upturned eaves, old buildings hung with neon signs. */
const C = {
  lacquer: 0xb32a2a,
  lacquerDark: 0x7e1d1d,
  gold: 0xe8b33a,
  goldDark: 0xb07f22,
  board: 0x231a1a,
  wall: 0x7d6b5e,
  wallDark: 0x5f5047,
  wallLight: 0x93806f,
  eave: 0x2f4a3a,
  eaveLight: 0x44664f,
  lattice: 0x5a2a1e,
  bamboo: 0xd9b36a,
  bambooDark: 0xa98443,
  duck: 0xc8642a,
  duckDark: 0x8e3f1a,
  stone: 0xd8d2c8,
  stoneDark: 0xaaa39a,
  road: 0x6f6a6e,
  roadDark: 0x615c60,
  roadLight: 0x7d787c,
  lane: 0xf0ebe0,
  lantern: 0xe23b2e,
  glow: 0xff7a45,
  bulb: 0xffc04a,
} as const

const NEON = [0xff4f7a, 0xffd23f, 0x4fe0ff, 0xff8a3d] as const

/** Red lanterns hanging from the eaves. */
const LANTERNS = [
  { x: 12, y: 30 },
  { x: 38, y: 29 },
  { x: 74, y: 29 },
  { x: 100, y: 30 },
]

interface Sign {
  x: number
  y: number
  w: number
  h: number
  neon: number
  seed: number
}

/** Vertical neon signs jutting from the buildings, placed from the stage so lights can find them. */
function signs(s: Stage): Sign[] {
  const out: Sign[] = []
  for (let i = 0, x = 2; x < s.W - 8; i++) {
    const r = hash(i + 808)
    const h = 26 + (r % 14)
    const y = Math.max(1, s.walkEnd - 18 - h - ((r >>> 6) % 8))
    out.push({ x, y, w: 10, h, neon: NEON[(r >>> 3) % NEON.length], seed: r })
    x += 18 + ((r >>> 10) % 16)
  }
  return out
}

/** Blocky made-up glyphs: shapes that read as a sign, never real words. */
function glyphs(p: Paint, g: Sign): void {
  for (let row = 0, y = g.y + 3; y + 6 <= g.y + g.h - 3; row++, y += 7) {
    const r = hash(g.seed + row * 131)
    for (let k = 0; k < 9; k++) if ((r >>> k) & 1) p(g.x + 2 + (k % 3) * 2, y + Math.floor(k / 3) * 2, 2, 2, g.neon)
  }
}

/** The neon itself: a border and the glyphs. */
function tubes(p: Paint, g: Sign): void {
  p(g.x + 1, g.y + 1, g.w - 2, 1, g.neon)
  p(g.x + 1, g.y + g.h - 2, g.w - 2, 1, g.neon)
  p(g.x + 1, g.y + 1, 1, g.h - 2, g.neon)
  p(g.x + g.w - 2, g.y + 1, 1, g.h - 2, g.neon)
  glyphs(p, g)
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, walkEnd, cartX, cartY } = s
  // Old buildings, stained, with dark windows.
  p(0, 0, W, walkEnd, C.wall)
  for (let x = 0; x < W; x += 36) {
    p(x, 0, 1, walkEnd, C.wallDark)
    for (let y = walkEnd - 34; y > -10; y -= 16) {
      p(x + 6, y, 8, 10, INK)
      p(x + 7, y + 1, 6, 8, C.wallDark)
      p(x + 22, y, 8, 10, INK)
      p(x + 23, y + 1, 6, 8, C.wallDark)
    }
  }
  for (let i = 0; i < (W * walkEnd) / 60; i++) {
    const r = hash(i + 6061)
    p(r % W, (r >>> 12) % Math.max(1, walkEnd), 1, 2, r % 2 ? C.wallDark : C.wallLight)
  }
  // Ground-floor shopfronts: shutters and a gold-on-black lintel.
  p(0, walkEnd - 14, W, 2, C.board)
  p(0, walkEnd - 12, W, 12, C.lacquerDark)
  for (let x = 0; x < W; x += 3) p(x, walkEnd - 12, 1, 12, C.board, 0.5)

  for (const g of signs(s)) {
    // Bracket back to the wall.
    p(g.x + g.w, g.y + 4, 4, 1, INK)
    p(g.x + g.w, g.y + g.h - 5, 4, 1, INK)
    p(g.x, g.y, g.w, g.h, INK)
    p(g.x + 1, g.y + 1, g.w - 2, g.h - 2, C.board)
    tubes(p, g)
  }

  // Narrow pavement, then the busy road.
  p(0, walkEnd, W, 1, INK)
  p(0, walkEnd + 1, W, 3, C.stoneDark)
  for (let x = 0; x < W; x += 5) p(x, walkEnd + 1, 1, 3, C.wallDark)
  p(0, walkEnd + 4, W, 1, C.wallDark)
  road(
    p,
    s,
    { road: C.road, dark: C.roadDark, light: C.roadLight, lane: C.lane, curb: C.stoneDark, curbShade: INK, walk: C.stoneDark, walkLine: C.wallDark },
    walkEnd + 5,
  )

  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.25)
}

function drawShop(p: Paint): void {
  // Dark wood lattice behind the counter.
  p(6, 20, 100, 31, C.lattice)
  for (let x = 8; x < 106; x += 5) p(x, 24, 1, 27, C.board, 0.6)
  for (let y = 28; y < 51; y += 5) p(6, y, 100, 1, C.board, 0.6)
  // Steamer baskets stacked on the left.
  for (let k = 0; k < 3; k++) {
    const y = 38 + k * 4
    p(10, y, 20, 4, INK)
    p(11, y + 1, 18, 3, C.bamboo)
    p(11, y + 3, 18, 1, C.bambooDark)
  }
  p(12, 36, 16, 2, INK)
  // Roast ducks hanging on a rail on the right.
  p(66, 31, 38, 1, C.gold)
  for (const x of [70, 79, 88, 97]) {
    p(x, 32, 1, 2, INK)
    p(x - 2, 34, 5, 9, INK)
    p(x - 1, 35, 3, 7, C.duck)
    p(x + 1, 36, 1, 5, C.duckDark)
  }

  // Lacquered pillars with gold bands.
  for (const x of [1, 105]) {
    p(x, 10, 6, 80, INK)
    p(x + 1, 10, 4, 80, C.lacquer)
    p(x + 1, 10, 1, 80, 0xd0453e)
    for (const y of [30, 60]) p(x + 1, y, 4, 2, C.gold)
  }

  // Tiled eaves, the ends curling up.
  p(0, 11, 112, 14, INK)
  p(1, 12, 110, 9, C.eave)
  for (let x = 2; x < 110; x += 4) p(x, 12, 2, 9, C.eaveLight)
  p(1, 21, 110, 3, C.gold)
  p(1, 23, 110, 1, C.goldDark)
  for (const [x, dir] of [[0, 1], [111, -1]] as const) {
    for (let k = 0; k < 4; k++) p(x + dir * k, 11 - k, 1, 2, INK)
    p(x + dir, 10, 1, 1, C.gold)
  }

  // Black board, gold letters.
  roofSign(p, C.board, C.gold, C.lacquerDark)
  p(21, 1, 70, 1, C.gold)

  // Red lanterns.
  for (const l of LANTERNS) {
    p(l.x, 24, 1, l.y - 27, INK)
    p(l.x - 2, l.y - 3, 5, 1, C.gold)
    p(l.x - 3, l.y - 2, 7, 5, INK)
    p(l.x - 2, l.y - 2, 5, 5, C.lantern)
    p(l.x, l.y - 1, 1, 2, C.bulb)
    p(l.x - 2, l.y + 3, 5, 1, C.gold)
    p(l.x, l.y + 4, 1, 2, C.lantern)
  }

  // Lacquer counter with gold trim.
  p(1, 49, 110, 5, INK)
  p(2, 50, 108, 2, C.gold)
  p(2, 52, 108, 1, C.goldDark)
  p(1, 53, 110, 24, INK)
  p(2, 54, 108, 22, C.lacquerDark)
  p(2, 54, 108, 1, C.lacquer)
  for (let x = 2; x < 110; x += 27) p(x, 54, 1, 22, C.gold, 0.5)

  // Carved panel and a stone step.
  p(1, 76, 110, 14, INK)
  p(2, 77, 108, 12, C.board)
  for (let x = 4; x < 108; x += 10) {
    p(x, 80, 6, 1, C.gold)
    p(x + 2, 81, 2, 4, C.gold)
    p(x, 85, 6, 1, C.gold)
  }
  p(1, 89, 110, 11, C.stone)
  p(1, 89, 110, 1, 0xeee9e0)
  p(1, 95, 110, 1, C.stoneDark)
  p(1, 100, 110, 2, INK)
}

function lights(s: Stage): Light[] {
  return [
    ...shopLights(s, LANTERNS, { cartW: CART_W, cartH: CART_H }),
    ...signs(s).map((g) => ({ x: g.x + g.w / 2, y: g.y + g.h / 2, rx: 14, ry: g.h * 0.7, strength: 0.75 })),
  ]
}

export const yaowarat: LocationTheme = {
  id: 'yaowarat',
  drawShop,
  drawBackdrop,
  lights,
  drawNight: (p, s) => {
    for (const g of signs(s)) tubes(p, g)
  },
  glowSpots: LANTERNS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.gold,
  indoor: 0,
  sky: () => [],
}
