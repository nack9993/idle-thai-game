import { CART_H, CART_W } from '../layout'
import { hash, INK, type LocationTheme, type Paint, type Stage, shopLights, wheel } from './paint'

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
  wood: 0xb8743f,
  woodLight: 0xd8975a,
  woodDark: 0x8a5230,
  cream: 0xfff1d6,
  red: 0xd9473b,
  redDark: 0xa8302b,
  teal: 0x2f9e9a,
  wall: 0xf0dcb4,
  steel: 0xb7bcc2,
  steelDark: 0x6b7076,
  coal: 0x4a3a36,
  ember: 0xf27a2e,
  bulb: 0xffe58a,
  glow: 0xffd56a,
  gold: 0xffd447,
} as const
const C = SOI_C

export const SOI_LANTERNS = [12, 38, 74, 100].map((x) => ({ x, y: 29 }))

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
  const { W, walkEnd, cartX, cartY } = s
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

  // Shop banners on the far sidewalk, either side of the cart.
  for (const bx of banners(s)) {
    const top = Math.max(2, walkEnd - 34)
    p(bx + 1, top, 2, walkEnd - top + 2, INK)
    p(bx - 2, top + 2, 8, 20, INK)
    p(bx - 1, top + 3, 6, 18, C.red)
    p(bx - 1, top + 3, 6, 2, C.gold)
    p(bx, top + 8, 4, 1, C.gold)
    p(bx + 1, top + 10, 2, 4, C.cream)
    p(bx - 1, top + 19, 6, 2, C.gold)
  }

  // Cart shadow on the road.
  p(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6, INK, 0.22)
}

function banners(s: Stage): number[] {
  return [s.cartX - 6, s.cartX + CART_W + 2].filter((bx) => bx >= 2 && bx <= s.W - 6)
}

/** Striped awning with a scalloped edge across the top of a stall. */
export function awning(p: Paint, stripes: readonly number[]): void {
  p(1, 11, 110, 12, INK)
  for (let i = 0; i < 14; i++) {
    const sx = 2 + i * 8 - 1
    const col = stripes[i % stripes.length]
    const x0 = Math.max(2, sx)
    const x1 = Math.min(110, sx + 8)
    p(x0, 12, x1 - x0, 10, col)
    p(x0, 12, x1 - x0, 2, INK, 0.12)
    if (x1 - x0 < 8) continue
    p(sx, 22, 8, 1, col)
    p(sx + 1, 23, 6, 1, col)
    p(sx + 2, 24, 4, 1, col)
    p(sx, 23, 1, 1, INK)
    p(sx + 7, 23, 1, 1, INK)
    p(sx + 1, 24, 1, 1, INK)
    p(sx + 6, 24, 1, 1, INK)
    p(sx + 2, 25, 4, 1, INK)
  }
}

/** Plain sign board on the roof, where the shop name is printed. */
export function roofSign(p: Paint, face: number, trim: number, post = INK): void {
  p(26, 9, 2, 3, post)
  p(84, 9, 2, 3, post)
  p(20, 0, 72, 11, INK)
  p(21, 1, 70, 9, face)
  p(21, 8, 70, 2, trim)
}

/** Small lanterns hanging on strings under the awning. */
export function lanterns(p: Paint, spots: readonly { x: number; y: number }[], bulb: number): void {
  for (const { x, y } of spots) {
    p(x, y - 4, 1, 2, INK)
    p(x - 1, y - 2, 3, 4, INK)
    p(x, y - 1, 1, 2, bulb)
  }
}

function drawShop(p: Paint): void {
  // Interior.
  p(6, 20, 100, 31, C.wall)
  p(8, 35, 96, 2, C.woodDark)
  const bottles: [number, number][] = [[17, C.red], [23, C.teal], [30, C.gold], [44, 0x78c24a], [65, C.red], [80, C.gold], [86, C.teal], [93, C.red]]
  for (const [x, col] of bottles) {
    p(x, 29, 4, 6, INK)
    p(x + 1, 30, 2, 5, col)
    p(x + 1, 28, 2, 1, INK)
  }
  // Pot (left) and charcoal grill (right).
  p(12, 38, 16, 12, INK)
  p(13, 39, 14, 11, C.steel)
  p(13, 39, 14, 2, C.steelDark)
  p(15, 42, 2, 6, 0xd8dde2)
  p(80, 42, 24, 8, INK)
  p(81, 43, 22, 7, C.coal)
  for (let x = 82; x < 103; x += 3) p(x, 47, 2, 1, C.ember)
  for (let x = 83; x < 102; x += 5) {
    p(x, 41, 1, 4, C.wood)
    p(x - 1, 42, 3, 2, 0x9a5a32)
  }

  // Poles.
  for (const x of [3, 106]) {
    p(x, 10, 4, 68, INK)
    p(x + 1, 10, 2, 68, C.wood)
  }

  awning(p, [C.red, C.cream, C.teal, C.cream])
  roofSign(p, C.cream, C.gold)
  lanterns(p, SOI_LANTERNS, C.bulb)

  // Counter.
  p(1, 49, 110, 5, INK)
  p(2, 50, 108, 2, C.woodLight)
  p(2, 52, 108, 1, C.wood)
  p(1, 53, 110, 24, INK)
  p(2, 54, 108, 22, C.wood)
  for (let x = 2; x < 110; x += 4) p(x, 54, 1, 22, C.woodDark, 0.35)

  // Skirt with a diamond band.
  p(1, 76, 110, 14, INK)
  p(2, 77, 108, 12, C.red)
  p(2, 78, 108, 1, C.cream)
  p(2, 87, 108, 1, C.cream)
  for (let x = 2; x < 106; x += 8) {
    p(x + 4, 80, 1, 1, C.teal)
    p(x + 3, 81, 3, 1, C.teal)
    p(x + 2, 82, 5, 1, C.gold)
    p(x + 3, 83, 3, 1, C.teal)
    p(x + 4, 84, 1, 1, C.teal)
  }

  // Leg and wheel.
  p(10, 90, 5, 10, INK)
  p(11, 90, 3, 9, C.woodDark)
  wheel(p, 86, 92, 9, C.woodDark)
}

export const soi: LocationTheme = {
  id: 'soi',
  drawShop,
  drawBackdrop,
  lights: (s) => [
    ...shopLights(s, SOI_LANTERNS, { cartW: CART_W, cartH: CART_H }),
    // Shop banners across the street glow faintly.
    ...[s.cartX - 4, s.cartX + CART_W + 4]
      .filter((x) => x >= 4 && x <= s.W - 4)
      .map((x) => ({ x, y: Math.max(2, s.walkEnd - 34) + 12, rx: 16, ry: 20, strength: 0.5 })),
  ],
  glowSpots: SOI_LANTERNS,
  glowColor: C.glow,
  bulbColor: C.bulb,
  signInk: C.redDark,
  indoor: 0,
  sky: () => [],
}
