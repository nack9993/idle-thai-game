import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { SHOP_YAOWARAT } from '../../art/farmSprites'
import { hash, INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'
import { road } from './soi'

/** Yaowarat: a red-lacquer shopfront under upturned eaves, old buildings hung with neon signs. */
const C = {
  lacquerDark: 0x7e1d1d,
  gold: 0xe8b33a,
  board: 0x231a1a,
  wall: 0x7d6b5e,
  wallDark: 0x5f5047,
  wallLight: 0x93806f,
  stoneDark: 0xaaa39a,
  road: 0x6f6a6e,
  roadDark: 0x615c60,
  roadLight: 0x7d787c,
  lane: 0xf0ebe0,
  glow: 0xff7a45,
  bulb: 0xffc04a,
} as const

const NEON = [0xff4f7a, 0xffd23f, 0x4fe0ff, 0xff8a3d] as const

/** The shop art's four red lanterns under the eaves. */
const LANTERNS = [
  { x: 11, y: 30 },
  { x: 39, y: 30 },
  { x: 74, y: 30 },
  { x: 102, y: 30 },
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

/** The Chinatown art's body sits 7px in from its eave tips and one row below its trimmed sign top. */
const ART = { dx: -7, dy: -2, overhang: 6 }

function drawShop(p: Paint): void {
  paintArt(p, SHOP_YAOWARAT, 0, SHOP_COUNTER_TOP, ART)
}

function drawShopFront(p: Paint): void {
  paintArt(p, SHOP_YAOWARAT, SHOP_COUNTER_TOP, CART_H, ART)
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
  drawShopFront,
  traysInArt: true,
  eaves: ART.overhang,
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
