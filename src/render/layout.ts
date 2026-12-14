/**
 * Scene layout. The scene is drawn in "art pixels" scaled by an integer number of
 * device pixels, so every pixel of the art lands on whole device pixels.
 * Functions that return Rects or points answer in CSS pixels.
 */

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Frame {
  /** CSS pixels per art pixel. */
  px: number
  artW: number
  artH: number
  /** Cart top-left, in art pixels. */
  cartX: number
  cartY: number
}

/** Art-pixel budget the scene is designed around (portrait phone). */
const DESIGN_W = 118
const DESIGN_H = 250
export const CART_W = 112
export const CART_H = 102
/** Station slots on the cart's counter, relative to the cart. */
export const SLOT = { x0: 7, w: 18, gap: 2, trayY: 55, hitTop: 40, hitBottom: 76 } as const
/** CSS room the HUD needs at the top and bottom of the screen. */
export const TOP_HUD = 96
export const BOTTOM_HUD = 100
const ROW_GAP = 34
const QUEUE_COLS = 5
/** Queue fills from the middle outwards, so a short queue stands in front of the cart. */
const COL_ORDER = [2, 1, 3, 0, 4]

export function frame(viewW: number, viewH: number, dpr = 1): Frame {
  const px = Math.max(1, Math.floor(Math.min(viewW / DESIGN_W, viewH / DESIGN_H) * dpr)) / dpr
  const artW = viewW / px
  const artH = viewH / px
  const cartX = Math.round((artW - CART_W) / 2)
  const cartY = Math.max(Math.ceil(TOP_HUD / px), Math.round(artH * 0.58) - CART_H)
  return { px, artW, artH, cartX, cartY }
}

export function slotX(i: number): number {
  return SLOT.x0 + i * (SLOT.w + SLOT.gap)
}

/** Tap area of station i: its counter slot plus the cart interior above it. */
export function stationRect(i: number, viewW: number, viewH: number, dpr = 1): Rect {
  const f = frame(viewW, viewH, dpr)
  return {
    x: (f.cartX + slotX(i)) * f.px,
    y: (f.cartY + SLOT.hitTop) * f.px,
    w: SLOT.w * f.px,
    h: (SLOT.hitBottom - SLOT.hitTop) * f.px,
  }
}

/** Feet position (art pixels) of queue slot i: two staggered rows of five below the cart. */
export function queueSlotArt(i: number, f: Frame): { x: number; y: number } {
  const col = COL_ORDER[i % QUEUE_COLS]
  const row = Math.floor(i / QUEUE_COLS)
  const top = f.cartY + CART_H
  const bottom = f.artH - BOTTOM_HUD / f.px
  const gap = Math.min(ROW_GAP, (bottom - top) / 2)
  const colW = Math.min(24, f.artW / (QUEUE_COLS + 0.5))
  const stagger = row === 0 ? -colW / 4 : colW / 4
  return {
    x: Math.round(f.artW / 2 + (col - 2) * colW + stagger),
    y: Math.round(top + gap * (row + 1)),
  }
}

export function queueSlot(i: number, viewW: number, viewH: number, dpr = 1): { x: number; y: number } {
  const f = frame(viewW, viewH, dpr)
  const p = queueSlotArt(i, f)
  return { x: p.x * f.px, y: p.y * f.px }
}
