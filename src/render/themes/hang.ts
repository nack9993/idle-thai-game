import type { Light } from '../lightmap'
import { CART_H, CART_W } from '../layout'
import { INK, type LocationTheme, type Paint, type Stage, shopLights } from './paint'
import { roofSign } from './soi'

/** Mall: a food court kiosk on polished tiles, glass shopfronts behind, the sky only through the windows. */
const C = {
  tile: 0xe7e2dc,
  tile2: 0xd3cdc6,
  grout: 0xc2bbb3,
  shine: 0xffffff,
  wall: 0xf2efe9,
  wallShade: 0xd9d4cc,
  counter: 0xfafafa,
  brand: 0x18a39a,
  brandDark: 0x0f6e68,
  glass: 0x9fc9d6,
  glassDark: 0x6f9fb0,
  frame: 0x8b8f95,
  ficus: 0x3f8f4a,
  ficusDark: 0x2c6b36,
  pot: 0x8b8f95,
  sky: 0x9fd3f2,
  skyline: 0x7fa9c6,
  cloud: 0xf4fbff,
  steel: 0xb7bcc2,
  steelDark: 0x6b7076,
  led: 0xfff6d8,
  glow: 0xfff3cf,
  bulb: 0xffffff,
} as const

/** Other shops' sign bands along the glass fronts. */
const SHOP_BANDS = [0xe0533d, 0x2f6fb8, 0xf2b134, 0x9a5fc8] as const

/** Spots along the LED strip under the fascia. */
const LEDS = [16, 40, 72, 96].map((x) => ({ x, y: 24 }))

const TILE = 16

/** The clerestory window across the top of the hall. */
function windowBand(s: Stage): { x: number; y: number; w: number; h: number } {
  const h = Math.max(0, s.walkEnd - 34)
  return { x: 0, y: 0, w: s.W, h }
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, H, walkEnd, cartX, cartY } = s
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

  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.15)
}

function drawShop(p: Paint): void {
  // White tiled back wall with menu light boxes either side of the vendor.
  p(6, 20, 100, 31, C.wall)
  for (let y = 26; y < 51; y += 5) p(6, y, 100, 1, C.wallShade)
  for (const x of [8, 84]) {
    p(x, 27, 20, 12, INK)
    p(x + 1, 28, 18, 10, C.led)
    for (let k = 0; k < 3; k++) {
      p(x + 2 + k * 6, 29, 4, 4, [0xd9473b, 0xf2b134, 0x78c24a][k])
      p(x + 2 + k * 6, 34, 4, 1, C.steelDark)
    }
  }
  // Steel hood and a bain-marie.
  p(36, 25, 40, 4, INK)
  p(37, 26, 38, 2, C.steel)
  p(84, 42, 20, 8, INK)
  p(85, 43, 18, 7, C.steel)
  for (let x = 86; x < 102; x += 6) p(x, 43, 5, 2, C.steelDark)

  // Slim white columns.
  for (const x of [2, 106]) {
    p(x, 10, 4, 80, INK)
    p(x + 1, 10, 2, 80, C.counter)
  }

  // Brand fascia with an LED strip.
  p(0, 11, 112, 14, INK)
  p(1, 12, 110, 9, C.brand)
  p(1, 14, 110, 1, C.counter)
  p(1, 21, 110, 2, C.brandDark)
  p(1, 23, 110, 1, C.led)

  // Backlit menu board.
  roofSign(p, C.counter, C.brand, C.steelDark)

  // Quartz counter top over a brand panel.
  p(1, 49, 110, 5, INK)
  p(2, 50, 108, 3, C.counter)
  p(2, 52, 108, 1, C.wallShade)
  p(1, 53, 110, 24, INK)
  p(2, 54, 108, 22, C.brandDark)
  p(2, 54, 108, 2, C.brand)
  // Kick plate, standing on the floor.
  p(1, 76, 110, 12, INK)
  p(2, 77, 108, 10, C.steel)
  p(2, 77, 108, 1, C.counter)
  p(2, 84, 108, 3, C.steelDark)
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
  drawBackdrop,
  lights,
  glowSpots: LEDS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.brandDark,
  indoor: 0.65,
  sky: (s) => {
    const w = windowBand(s)
    return w.h > 0 ? [w] : []
  },
}
