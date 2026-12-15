import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import type { Sprite } from '../../art/pixels'
import { SHOP_HANG } from '../../art/farmSprites'
import { INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'
import { HANG_STREET as T } from '../../art/streetArt'
import { streetTiles, streetUrls, walkTop } from './streetTiles'

/** Mall: a food court kiosk on polished tiles, glass shopfronts behind, the sky only through the windows. */
const C = {
  tile: 0xe7e2dc,
  tile2: 0xd3cdc6,
  grout: 0xc2bbb3,
  shine: 0xffffff,
  wall: 0xf2efe9,
  wallShade: 0xd9d4cc,
  brandDark: 0x0f6e68,
  glass: 0x9fc9d6,
  frame: 0x8b8f95,
  ficus: 0x3f8f4a,
  ficusDark: 0x2c6b36,
  pot: 0x8b8f95,
  sky: 0x9fd3f2,
  skyline: 0x7fa9c6,
  cloud: 0xf4fbff,
  steelDark: 0x6b7076,
  glow: 0xfff3cf,
  bulb: 0xffffff,
} as const

/** Other shops' sign bands along the glass fronts. */
const SHOP_BANDS = [0xe0533d, 0x2f6fb8, 0xf2b134, 0x9a5fc8] as const

/** Spots along the kiosk art's ceiling light tube. */
const LEDS = [44, 64].map((x) => ({ x, y: 26 }))

const TILE = 16

/** The clerestory window across the top of the hall (the code-drawn one: the fallback backdrop). */
function windowBand(s: Stage): { x: number; y: number; w: number; h: number } {
  const h = Math.max(0, s.walkEnd - 34)
  return { x: 0, y: 0, w: s.W, h }
}

/** The clerestory window in the hall art, clipped to the stage; empty when it is above the top. */
function artWindow(s: Stage): { x: number; y: number; w: number; h: number }[] {
  const y = walkTop(s, T, WALK_TRIM) + ART_WINDOW.y
  const top = Math.max(0, y)
  const h = y + ART_WINDOW.h - top
  return h > 0 ? [{ x: 0, y: top, w: s.W, h }] : []
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, H, walkEnd } = s
  // Clerestory window: sky and a far skyline, behind mullions.
  const win = windowBand(s)
  if (win.h > 0) {
    p(0, 0, W, win.h, C.sky)
    for (let x = 0; x < W; x += 13) {
      const top = Math.max(0, win.h - 6 - ((x * 7) % 11))
      p(x, top, 11, win.h - top, C.skyline)
    }
    p(10, Math.max(0, win.h - 20), 12, 2, C.cloud)
    p(70, Math.max(0, win.h - 26), 16, 2, C.cloud)
    for (let x = 0; x < W; x += 24) p(x, 0, 2, win.h, C.frame)
    p(0, win.h, W, 2, C.frame)
  }

  // Glass shopfronts with sign bands, a ficus between each.
  const top = win.h + 2
  p(0, top, W, walkEnd - top, C.wall)
  for (let i = 0, x = 4; x < W; i++, x += 40) {
    p(x, top + 2, 32, 4, SHOP_BANDS[i % SHOP_BANDS.length])
    p(x, top + 6, 32, walkEnd - top - 6, C.frame)
    p(x + 1, top + 7, 30, walkEnd - top - 7, C.glass)
    p(x + 16, top + 7, 1, walkEnd - top - 7, C.frame)
    p(x + 3, top + 8, 2, walkEnd - top - 10, C.shine, 0.5)
    p(x + 20, top + 10, 1, walkEnd - top - 14, C.shine, 0.4)
    // Ficus in a steel planter.
    const fx = x + 35
    if (fx + 4 < W && walkEnd - top > 20) {
      p(fx - 1, walkEnd - 7, 6, 7, INK)
      p(fx, walkEnd - 6, 4, 6, C.pot)
      p(fx + 1, walkEnd - 14, 2, 8, C.steelDark)
      p(fx - 2, walkEnd - 22, 8, 9, C.ficusDark)
      p(fx - 1, walkEnd - 21, 6, 6, C.ficus)
    }
  }
  p(0, walkEnd - 1, W, 1, C.wallShade)

  // Polished tile floor right down the screen; ceiling lights shine on it.
  p(0, walkEnd, W, H - walkEnd, C.tile)
  for (let y = walkEnd; y < H; y += TILE) {
    for (let x = ((y - walkEnd) / TILE) % 2 ? TILE : 0; x < W; x += TILE * 2) p(x, y, TILE, TILE, C.tile2)
    p(0, y, W, 1, C.grout)
  }
  for (let x = 0; x < W; x += TILE) p(x, walkEnd, 1, H - walkEnd, C.grout)
  for (let x = 20; x < W; x += 48) {
    for (let y = walkEnd + 8; y < H; y += 40) p(x, y, 3, 10, C.shine, 0.45)
  }
  drawOver(p, s)
}

/** The kiosk's shadow; the floor art has its own shine. */
function drawOver(p: Paint, s: Stage): void {
  p(s.cartX + 4, s.cartY + CART_H - 6, CART_W - 4, 6, INK, 0.15)
}

/** Rows of floor under the shopfronts in the art, hidden under the baseboard strip. */
const WALK_TRIM = 23
/** The clerestory window's rows in the hall art, tile pixels. */
const ART_WINDOW = { y: 7, h: 14 }

/** The tile border across the floor, between the queue's first two rows (its bottom row). */
function laneYs(s: Stage): number[] {
  return [Math.round((s.row0 + s.row1) / 2) - 14 + T.lane.h - 1]
}

/** The kiosk art stops 13 rows short of CART_H: repeat a plain row of its teal counter front to reach the floor. */
const STRETCH_ROW = 77
const KIOSK: Sprite = (() => {
  const add = CART_H + 2 - SHOP_HANG.h
  const rows = [...SHOP_HANG.rows.slice(0, STRETCH_ROW + 1), ...Array<string>(add).fill(SHOP_HANG.rows[STRETCH_ROW]), ...SHOP_HANG.rows.slice(STRETCH_ROW + 1)]
  return { ...SHOP_HANG, h: rows.length, rows }
})()

/** The kiosk's canopy is 2px wider than its body on each side. */
const ART = { dx: -2, dy: -1, overhang: 2 }

function drawShop(p: Paint): void {
  paintArt(p, KIOSK, 0, SHOP_COUNTER_TOP, ART)
}

function drawShopFront(p: Paint): void {
  paintArt(p, KIOSK, SHOP_COUNTER_TOP, CART_H, ART)
}

function lights(s: Stage): Light[] {
  const out = shopLights(s, LEDS, { cartW: CART_W, cartH: CART_H, bulbRx: 30, bulbRy: 24, bulbStrength: 0.8 })
  // Ceiling downlights over the hall floor.
  for (let x = 20; x < s.W; x += 48) {
    for (let y = s.walkEnd + 12; y < s.H; y += 40) out.push({ x: x + 1, y, rx: 28, ry: 22, strength: 0.6 })
  }
  return out
}

export const hang: LocationTheme = {
  id: 'hang',
  drawShop,
  drawShopFront,
  traysInArt: true,
  eaves: ART.overhang,
  drawBackdrop,
  tiles: { urls: streetUrls(T), place: (s) => streetTiles(s, T, { laneYs: laneYs(s), walkTrim: WALK_TRIM }), drawOver },
  lights,
  glowSpots: LEDS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.brandDark,
  indoor: 0.65,
  // The sky shows through the art's window; the night tint must darken that patch, not the code-drawn one.
  sky: artWindow,
}
