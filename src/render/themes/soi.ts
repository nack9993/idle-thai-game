import { CART_H, CART_W } from '../layout'
import { SHOP_SOI } from '../../art/farmSprites'
import { type Sprite, spriteRuns } from '../../art/pixels'
import { STREET_PROPS } from '../../art/streetProps'
import { SOI_STREET as T } from '../../art/streetArt'
import { streetTiles, streetUrls } from './streetTiles'
import { hash, INK, type LocationTheme, type Paint, paintArt, SHOP_COUNTER_TOP, type Stage, shopLights } from './paint'

/** Home alley: a wooden push cart on a quiet soi in front of the house. */
export const SOI_C = {
  sidewalk: 0xe9c9a6,
  sidewalkLine: 0xd6b08a,
  curb: 0xcdbca4,
  curbShade: 0x9a8c7a,
  grass: 0x6fb35c,
  grassDark: 0x4f9a45,
  grassLight: 0x8fcf6a,
  road: 0x9d968f,
  roadDark: 0x8a837c,
  roadLight: 0xaba49d,
  lane: 0xf2e3c4,
  cream: 0xfff1d6,
  red: 0xd9473b,
  redDark: 0xa8302b,
  bulb: 0xffe58a,
  glow: 0xffd56a,
  gold: 0xffd447,
} as const
const C = SOI_C

/** Bulbs under the cart's awning, where its art draws them. */
export const SOI_LANTERNS = [12, 38, 74, 100].map((x) => ({ x, y: 30 }))

/** Road, curb and sidewalk shared by the outdoor locations; `ground` paints the queue's road. */
export function road(
  p: Paint,
  s: Stage,
  o: { road: number; dark: number; light: number; lane: number | null; curb: number; curbShade: number; walk: number; walkLine: number },
  top: number,
): void {
  const { W, H } = s
  const roadEnd = H - 16
  p(0, top, W, roadEnd - top, o.road)
  for (let i = 0; i < (W * (roadEnd - top)) / 40; i++) {
    const r = hash(i + 7919)
    p(r % W, top + ((r >>> 12) % (roadEnd - top)), 1, 1, r % 2 ? o.dark : o.light)
  }
  if (o.lane !== null) {
    for (const y of [s.cartY + CART_H - 22, Math.round((s.row0 + s.row1) / 2) - 8]) {
      for (let x = -4; x < W; x += 18) p(x, y, 10, 2, o.lane)
    }
  }
  p(0, roadEnd, W, 1, o.curbShade)
  p(0, roadEnd + 1, W, 2, o.curb)
  p(0, roadEnd + 3, W, H - roadEnd - 3, o.walk)
  for (let x = 4; x < W; x += 16) p(x, roadEnd + 3, 1, H, o.walkLine)
}

function drawBackdrop(p: Paint, s: Stage): void {
  const { W, walkEnd } = s
  const grassEnd = walkEnd + 10

  p(0, 0, W, walkEnd, C.sidewalk)
  for (let y = 9; y < walkEnd; y += 10) p(0, y, W, 1, C.sidewalkLine)
  for (let row = 0; row * 10 < walkEnd; row++) {
    for (let x = row % 2 ? 8 : 0; x < W; x += 16) p(x, row * 10, 1, 9, C.sidewalkLine)
  }

  p(0, walkEnd, W, 1, C.curb)
  p(0, walkEnd + 1, W, 1, C.curbShade)
  p(0, walkEnd + 2, W, grassEnd - walkEnd - 4, C.grass)
  for (let x = 0; x < W; x += 3) {
    const r = hash(x)
    if (r % 3 === 0) p(x, walkEnd + 3 + (r % 5), 1, 2, C.grassDark)
    if (r % 7 === 0) p(x + 1, walkEnd + 2 + (r % 4), 1, 1, C.grassLight)
  }
  p(0, grassEnd - 2, W, 1, C.curb)
  p(0, grassEnd - 1, W, 1, C.curbShade)

  road(
    p,
    s,
    { road: C.road, dark: C.roadDark, light: C.roadLight, lane: C.lane, curb: C.curb, curbShade: C.curbShade, walk: C.sidewalk, walkLine: C.sidewalkLine },
    grassEnd,
  )

  drawOver(p, s)
}

/** Sidewalk props on the far side either side of the cart, and the cart's shadow on the road. */
function drawOver(p: Paint, s: Stage): void {
  const { cartX, cartY } = s
  for (const prop of props(s)) drawProp(p, prop.art, prop.x, prop.y)
  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.22)
}

function drawProp(p: Paint, art: Sprite, x: number, y: number): void {
  for (const r of spriteRuns(art)) p(x + r.x, y + r.y, r.len, 1, r.color)
}

/**
 * A street lamp left of the cart (its lamp hangs toward the cart) and a shop sign right of it, both
 * standing on the far sidewalk; `glow` is where each lights up at night, in the prop's own pixels.
 */
const PROP_SLOTS = [
  { art: STREET_PROPS.streetLamp, side: 'left', glow: { x: 11, y: 11, strength: 1 } },
  { art: STREET_PROPS.shopSign, side: 'right', glow: { x: 9, y: 15, strength: 0.5 } },
] as const

function props(s: Stage) {
  return PROP_SLOTS.map((slot) => ({
    ...slot,
    x: slot.side === 'left' ? s.cartX - slot.art.w - 1 : s.cartX + CART_W + 2,
    y: s.walkEnd + 2 - slot.art.h,
  })).filter((prop) => prop.x >= 0 && prop.x + prop.art.w <= s.W)
}

/** Lane lines (their bottom row): one level with the cart's counter, one between the queue's first two rows. */
function laneYs(s: Stage): number[] {
  return [s.cartY + CART_H - 22, Math.round((s.row0 + s.row1) / 2) - 8].map((y) => y + T.lane.h - 1)
}

/** First row of the cart's counter top: rows above it stand behind the vendor, rows from it in front. */
export const SOI_COUNTER_TOP = SHOP_COUNTER_TOP

/** The cart's back: sign, awning, bulbs and the shelf wall the vendor stands against. */
function drawShop(p: Paint): void {
  paintArt(p, SHOP_SOI, 0, SOI_COUNTER_TOP)
}

/** The counter, skirt, leg and wheel, in front of the vendor. The wheel rim's last rows fall past CART_H. */
function drawShopFront(p: Paint): void {
  paintArt(p, SHOP_SOI, SOI_COUNTER_TOP, CART_H)
}

export const soi: LocationTheme = {
  id: 'soi',
  drawShop,
  drawShopFront,
  traysInArt: true,
  drawBackdrop,
  tiles: { urls: streetUrls(T), place: (s) => streetTiles(s, T, { laneYs: laneYs(s) }), drawOver },
  lights: (s) => [
    ...shopLights(s, SOI_LANTERNS, { cartW: CART_W, cartH: CART_H }),
    // The street lamp burns; the shop sign glows faintly.
    ...props(s).map((prop) => ({ x: prop.x + prop.glow.x, y: prop.y + prop.glow.y, rx: 16, ry: 20, strength: prop.glow.strength })),
  ],
  glowSpots: SOI_LANTERNS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.redDark,
  indoor: 0,
  sky: () => [],
}
