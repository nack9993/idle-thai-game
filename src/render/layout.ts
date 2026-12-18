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
  /** Scale of the DOM HUD, so the scene keeps clear of it. */
  ui: number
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
/** Narrowest CSS width a station's tap area may shrink to. */
const MIN_TAP = 44
const ROW_GAP = 34
/** Strip of road in front of the cart kept for shop decor; the queue starts below it. */
export const FRONT_STRIP = 20
const QUEUE_COLS = 5

/** True for phone-sized views, where the game is drawn zoomed out. */
export function isPhone(viewW: number, viewH: number): boolean {
  return Math.min(viewW, viewH) < 600
}

/** Scale of the DOM HUD: smaller on phones, so the screen feels less cramped. */
export function uiZoom(viewW: number, viewH: number): number {
  return isPhone(viewW, viewH) ? 0.88 : 1
}

/** How far the scene is zoomed out from the largest art pixel that fits. */
function sceneZoom(viewW: number, viewH: number): number {
  return isPhone(viewW, viewH) ? 0.8 : 1
}

export function frame(viewW: number, viewH: number, dpr = 1): Frame {
  const fit = Math.min(viewW / DESIGN_W, viewH / DESIGN_H) * dpr
  // Zoom out, but never so far that a station's tap area drops under MIN_TAP.
  const minTap = Math.min(Math.floor(fit), Math.ceil((MIN_TAP / (SLOT.w + SLOT.gap)) * dpr))
  const device = Math.max(1, minTap, Math.floor(fit * sceneZoom(viewW, viewH)))
  const px = device / dpr
  const artW = viewW / px
  const artH = viewH / px
  const ui = uiZoom(viewW, viewH)
  const cartX = Math.round((artW - CART_W) / 2)
  const cartY = Math.max(Math.ceil((TOP_HUD * ui) / px), Math.round(artH * 0.58) - CART_H)
  return { px, artW, artH, cartX, cartY, ui }
}

/** The blank name board on the cart's roof, in art pixels relative to the cart (the same in every shop's art). */
export const ROOF_SIGN = { x: 20, w: 72, h: 11 } as const

/** The roof sign board on screen, in CSS pixels. */
export function roofSignRect(f: Frame): Rect {
  return { x: (f.cartX + ROOF_SIGN.x) * f.px, y: f.cartY * f.px, w: ROOF_SIGN.w * f.px, h: ROOF_SIGN.h * f.px }
}

export function slotX(i: number): number {
  return SLOT.x0 + i * (SLOT.w + SLOT.gap)
}

/** Tap area of station i: its counter slot, out to half the gap each side, plus the cart interior above it. */
export function stationRect(i: number, viewW: number, viewH: number, dpr = 1): Rect {
  const f = frame(viewW, viewH, dpr)
  return {
    x: (f.cartX + slotX(i) - SLOT.gap / 2) * f.px,
    y: (f.cartY + SLOT.hitTop) * f.px,
    w: (SLOT.w + SLOT.gap) * f.px,
    h: (SLOT.hitBottom - SLOT.hitTop) * f.px,
  }
}

/**
 * Feet position (art pixels) of queue place i, where 0 is first in line.
 * The line snakes through staggered rows of five below the cart: the front row
 * runs left to right, the next right to left, so when someone is served
 * everyone behind steps one place forward and nobody crosses paths.
 */
export function queueSlotArt(i: number, f: Frame): { x: number; y: number } {
  const row = Math.floor(i / QUEUE_COLS)
  const k = i % QUEUE_COLS
  const col = row % 2 === 0 ? k : QUEUE_COLS - 1 - k
  const top = f.cartY + CART_H + FRONT_STRIP
  const bottom = f.artH - (BOTTOM_HUD * f.ui) / f.px
  const gap = Math.min(ROW_GAP, (bottom - top) / 2)
  const colW = Math.min(24, f.artW / (QUEUE_COLS + 0.5))
  const stagger = row === 0 ? -colW / 4 : colW / 4
  return {
    x: Math.round(f.artW / 2 + (col - 2) * colW + stagger),
    // Floor, so the back row never pokes into the bottom HUD.
    y: Math.floor(top + gap * (row + 1)),
  }
}

export function queueSlot(i: number, viewW: number, viewH: number, dpr = 1): { x: number; y: number } {
  const f = frame(viewW, viewH, dpr)
  const p = queueSlotArt(i, f)
  return { x: p.x * f.px, y: p.y * f.px }
}


/**
 * Feet y (art pixels) of the walkway between the two queue rows. Customers walk
 * in and out along it, so they pass between the lines instead of through people.
 */
export function aisleY(f: Frame): number {
  return Math.round((queueSlotArt(0, f).y + queueSlotArt(QUEUE_COLS, f).y) / 2)
}

/** Where a visitor stands: on the front strip just below the cart, at the right edge, clear of the line. */
export function visitorSpotArt(f: Frame): { x: number; y: number } {
  return { x: Math.round(f.artW - 14), y: Math.round(f.cartY + CART_H + FRONT_STRIP * 0.7) }
}
