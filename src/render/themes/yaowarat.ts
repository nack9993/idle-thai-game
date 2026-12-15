import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { SHOP_YAOWARAT } from '../../art/farmSprites'
import { hash, INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'
import { YAOWARAT_STREET as T } from '../../art/streetArt'
import { repeatsX, streetTiles, streetUrls, walkTop } from './streetTiles'
import { road } from './soi'

/** Yaowarat: a red-lacquer shopfront under upturned eaves on Chinatown's busy main road. */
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

/** The shop art's four red lanterns under the eaves. */
const LANTERNS = [
  { x: 11, y: 30 },
  { x: 39, y: 30 },
  { x: 74, y: 30 },
  { x: 102, y: 30 },
]

/** What lights up in the street art at night, tile pixels: signboards, lit shop interiors, lanterns. */
const ART_GLOWS = [
  // Gold shop: the big red-and-gold signboard and the glittering display inside.
  { x: 1, y: 136, w: 53, h: 19, color: 0xff6a3d, alpha: 0.3 },
  { x: 27, y: 164, w: 22, h: 14, color: 0xffd56a, alpha: 0.3 },
  // Herbal shop sign, kitchen sign and menu board, the fruit stall's awning.
  { x: 70, y: 156, w: 28, h: 7, color: 0xff6a3d, alpha: 0.3 },
  { x: 132, y: 157, w: 20, h: 6, color: 0xffb04a, alpha: 0.35 },
  { x: 139, y: 165, w: 25, h: 5, color: 0xfff1d6, alpha: 0.35 },
  { x: 172, y: 156, w: 46, h: 11, color: 0xffb04a, alpha: 0.25 },
] as const

/** The herbal shop's two red lanterns in the art, tile pixels (centres). */
const ART_LAMPS = [
  { x: 64, y: 159 },
  { x: 105, y: 159 },
] as const

/** Every repeat of the art's glows and lamps that falls on the stage, world pixels. */
function artGlows(s: Stage) {
  const top = walkTop(s, T)
  const xs = repeatsX(s, T.walk.w)
  return {
    glows: xs.flatMap((x0) => ART_GLOWS.map((g) => ({ ...g, x: x0 + g.x, y: top + g.y }))).filter((g) => g.y + g.h > 0),
    lamps: xs.flatMap((x0) => ART_LAMPS.map((l) => ({ x: x0 + l.x, y: top + l.y }))),
  }
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, walkEnd } = s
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

  drawOver(p, s)
}

/** The shop's shadow on the road. */
function drawOver(p: Paint, s: Stage): void {
  p(s.cartX + 4, s.cartY + CART_H - 6, CART_W - 4, 6, INK, 0.25)
}

/** The lane line (its strip's bottom row): level with the counter, and between the queue's rows. */
function laneYs(s: Stage): number[] {
  return [s.cartY + CART_H - 22, Math.round((s.row0 + s.row1) / 2) - 8].map((y) => y + T.lane.h - 1)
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
    // Light spilling from the art's shopfronts and lanterns onto the pavement.
    ...artGlows(s)
      .glows.map((g) => ({ x: g.x + g.w / 2, y: g.y + g.h, rx: Math.max(14, g.w / 2), ry: 14, strength: 0.6 }))
      .concat(artGlows(s).lamps.map((l) => ({ x: l.x, y: l.y, rx: 10, ry: 10, strength: 0.7 })))
      .filter((l) => l.x >= 0 && l.x <= s.W && l.y >= 0 && l.y <= s.H),
  ]
}

export const yaowarat: LocationTheme = {
  id: 'yaowarat',
  drawShop,
  drawShopFront,
  traysInArt: true,
  eaves: ART.overhang,
  drawBackdrop,
  tiles: { urls: streetUrls(T), place: (s) => streetTiles(s, T, { laneYs: laneYs(s) }), drawOver },
  lights,
  // The art's signboards and shop interiors glow, its lanterns light up.
  drawNight: (p, s) => {
    const { glows, lamps } = artGlows(s)
    for (const g of glows) p(g.x, g.y, g.w, g.h, g.color, g.alpha)
    for (const l of lamps) p(l.x - 1, l.y - 2, 3, 4, 0xff6a3d)
  },
  glowSpots: LANTERNS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.gold,
  indoor: 0,
  sky: () => [],
}
