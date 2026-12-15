import { DECOR, LIGHT_BULBS, type DecorSpriteId } from '../art/decor'
import type { UpgradeId } from '../core/types'
import { CART_H, CART_W, FRONT_STRIP, type Frame } from './layout'
import type { Light } from './lightmap'

/**
 * Where shop decor stands for a given set of decor tiers. Pure, so placement is testable
 * without Pixi. Street pieces stand on the strip of road in front of the cart, ahead of
 * the queue and below the counter; cart pieces hang on the cart itself.
 */

export type DecorLayer = 'street' | 'cart'

export interface DecorPiece {
  sprite: DecorSpriteId
  /** Top-left, art pixels: world coords for street pieces, cart-relative for cart pieces. */
  x: number
  y: number
  layer: DecorLayer
  /** Which decor item put it here, for the buy sparkle. */
  item: UpgradeId
}

export type DecorTiers = Readonly<Record<UpgradeId, number>>

/** Horizontal offsets from the cart's center for each spot in front of it. */
const SPOT = {
  leftTable: -44,
  rightTable: 44,
  /** Stools stand in front of the table, either side of its middle. */
  stoolOut: 7,
  parasolL: -38,
  parasolR: 38,
  plantL: -20,
  plantR: 20,
  shrine: -9,
  sign: 10,
} as const

/** Cart-relative spots for pieces hung on the cart. */
const ON_CART = {
  bunting: { x: 20, y: -3 },
  // Just under the awning's scalloped edge, between the lanterns.
  lights: { x: 8, y: 24 },
  fan: { x: 98, y: 21 },
} as const

/** Line the street pieces stand on: on the road just in front of the cart. */
export function decorFeetY(f: Frame): number {
  return f.cartY + CART_H + FRONT_STRIP - 2
}

export function decorPieces(tiers: DecorTiers, f: Frame): DecorPiece[] {
  const mid = f.cartX + CART_W / 2
  const feet = decorFeetY(f)
  // Two rows: parasols, the shrine and the sign stand further back; tables a little back
  // so the stools in front of them draw over their legs.
  const back = feet - 5
  const mid2 = feet - 2
  const pieces: (DecorPiece & { depth: number })[] = []
  const stand = (item: UpgradeId, sprite: DecorSpriteId, dx: number, feetY: number) => {
    const s = DECOR[sprite]
    pieces.push({ sprite, item, layer: 'street', x: Math.round(mid + dx - s.w / 2), y: feetY - s.h, depth: feetY })
  }
  const hang = (item: UpgradeId, sprite: DecorSpriteId, at: { x: number; y: number }) => {
    pieces.push({ sprite, item, layer: 'cart', x: at.x, y: at.y, depth: 0 })
  }
  const tableSet = (cx: number, withTable: boolean) => {
    stand('seats', 'stool', cx - SPOT.stoolOut, feet)
    stand('seats', 'stool', cx + SPOT.stoolOut, feet)
    if (withTable) stand('seats', 'table', cx, mid2)
  }

  const { seats, promo, tips, shade } = tiers

  if (shade >= 1) stand('shade', shade >= 2 ? 'parasolBig' : 'parasol', SPOT.parasolL, back)
  if (shade >= 3) stand('shade', 'parasolBig', SPOT.parasolR, back)
  if (shade >= 2) hang('shade', 'fan', ON_CART.fan)

  if (seats >= 1) tableSet(SPOT.leftTable, seats >= 2)
  if (seats >= 3) tableSet(SPOT.rightTable, true)

  if (tips >= 1) {
    stand('tips', 'plant', SPOT.plantL, feet)
    stand('tips', 'plant', SPOT.plantR, feet)
  }
  if (tips >= 2) hang('tips', 'stringLights', ON_CART.lights)
  if (tips >= 3) stand('tips', 'spiritHouse', SPOT.shrine, back)

  if (promo >= 1) hang('promo', 'bunting', ON_CART.bunting)
  if (promo >= 2) stand('promo', promo >= 3 ? 'neon' : 'lightbox', SPOT.sign, back)

  // Painter's order: further back first; stable for equal depth.
  return pieces
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.depth - b.p.depth || a.i - b.i)
    .map(({ p: { depth: _, ...piece } }) => piece)
}

/** Extra night light the decor throws, in world art pixels. */
export function decorLights(tiers: DecorTiers, f: Frame): Light[] {
  const lights: Light[] = []
  for (const p of decorPieces(tiers, f)) {
    const s = DECOR[p.sprite]
    const ox = p.layer === 'cart' ? f.cartX : 0
    const oy = p.layer === 'cart' ? f.cartY : 0
    const cx = ox + p.x + s.w / 2
    if (p.sprite === 'lightbox') lights.push({ x: cx, y: oy + p.y + 7, rx: 22, ry: 18, strength: 0.55 })
    if (p.sprite === 'neon') lights.push({ x: cx, y: oy + p.y + 8, rx: 32, ry: 26, strength: 0.9 })
    if (p.sprite === 'spiritHouse') lights.push({ x: cx, y: oy + p.y + 12, rx: 16, ry: 16, strength: 0.5 })
    if (p.sprite === 'stringLights') {
      for (const x of LIGHT_BULBS) lights.push({ x: ox + p.x + x, y: oy + p.y + s.h - 2, rx: 12, ry: 10, strength: 0.4 })
    }
  }
  return lights
}
