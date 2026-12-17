/**
 * Farm screen layout for a portrait phone, in CSS pixels: a row of pens on top (the location's pens), the 3×3
 * field in the middle and the barn / compost / farmhand row just above the hotbar.
 * Pure, so the scene (art) and the overlay (labels) can share it.
 */
import { pensFor } from '../core/data'
import type { AnimalId } from '../core/types'
import { PLANT_STAGES } from '../art/farmSprites'
import { type Rect, uiZoom } from './layout'

export interface FarmLayout {
  /** Only the pens laid out (the current location's). */
  pens: Partial<Record<AnimalId, Rect>>
  /** 9 plot slots, row by row; slot i is plot i once bought. */
  plots: Rect[]
  barn: Rect
  compost: Rect
  sign: Rect
  /** The dirt patch the plots sit in. */
  field: Rect
}

/** Safe-area insets in CSS pixels (notch, home indicator). */
export interface Insets {
  top: number
  bottom: number
}

export const NO_INSETS: Insets = { top: 0, bottom: 0 }

/**
 * Where FarmHud puts its pantry board and seed tray, in HUD units (CSS px before the HUD's
 * `--ui-zoom` scale), measured from the safe-area edges. FarmHud styles both boxes from these,
 * so the scene's reserved bands and the overlay can't drift apart. The tray opens over the building
 * row only while sowing, so the farm reserves no room for it; it must never reach the plots.
 */
export const FARM_OVERLAY = {
  pantryTop: 68,
  pantryH: 66,
  /** Top of the hotbar. */
  hotbarTop: 108,
  trayBottom: 104,
  trayH: 108,
} as const

/** Clear space between the pantry board and the pens. */
const TOP_GAP = 8
/** Clear space between the building labels and the hotbar: the tutorial's goal line sits here. */
const BOTTOM_GAP = 36

/** Screen bands (CSS px) the overlay covers at the top and bottom; the farm is laid out between them. */
export function overlayBands(w: number, h: number, insets: Insets = NO_INSETS): { top: number; bottom: number } {
  const z = uiZoom(w, h)
  return {
    top: insets.top + (FARM_OVERLAY.pantryTop + FARM_OVERLAY.pantryH) * z,
    bottom: insets.bottom + FARM_OVERLAY.hotbarTop * z,
  }
}

const SIDE = 14
const COL_GAP = 10
/** CSS room under each building for its overlay label. */
export const OBJECT_LABEL_ROOM = 14
/** Between the pens and the field: the harvest-all button sits here. */
const PEN_GAP = 26
const OBJECT_GAP = 8
const FIELD_PAD = 14
const PLOT_GAP = 14
/** Smallest plot cell, CSS px: the codebase's tap minimum. */
const MIN_CELL = 44
/** Smallest pen / building row: room for its label, its bar and a tap. */
const MIN_ROW = 48

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Height of a field whose cells are `cell` px tall, with its padding and gaps scaled by `k`. */
const fieldHeight = (cell: number, k = 1) => (2 * FIELD_PAD + 2 * PLOT_GAP) * k + 3 * cell

/** `n` equal columns across the screen (three by default), as used by the pen row and the building row. */
function columns(w: number, y: number, h: number, n = 3): Rect[] {
  const colW = Math.floor((w - 2 * SIDE - (n - 1) * COL_GAP) / n)
  const x0 = Math.round((w - (n * colW + (n - 1) * COL_GAP)) / 2)
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * (colW + COL_GAP), y, w: colW, h }))
}

/** `pens`: left to right, the pens to lay out (2 or 3); the home alley's by default. */
export function farmLayout(w: number, h: number, insets: Insets = NO_INSETS, pens: readonly AnimalId[] = pensFor(0)): FarmLayout {
  const bands = overlayBands(w, h, insets)
  const top = Math.ceil(bands.top + TOP_GAP)
  const bottom = Math.floor(h - bands.bottom - BOTTOM_GAP)
  const avail = Math.max(0, bottom - top)

  // Tall screens: the pen and building rows get their preferred height and the field the rest.
  // Shorter screens: the rows give up height first (down to MIN_ROW), so the plots stay MIN_CELL tall.
  // Screens too short even for that (small phones, landscape): everything shrinks together by `k`.
  const k = Math.min(1, avail / (PEN_GAP + OBJECT_GAP + fieldHeight(MIN_CELL) + 2 * MIN_ROW))
  const penPref = Math.round(clamp(avail * 0.21, 96, 132))
  const objPref = Math.round(clamp(avail * 0.2, 96, 124))
  const rowRoom = avail - k * (PEN_GAP + OBJECT_GAP + fieldHeight(MIN_CELL))
  const fits = rowRoom >= penPref + objPref
  const penH = fits ? penPref : Math.floor((rowRoom * penPref) / (penPref + objPref))
  const objH = fits ? objPref : Math.floor((rowRoom * objPref) / (penPref + objPref))
  const penGap = Math.round(PEN_GAP * k)
  const fieldPad = Math.floor(FIELD_PAD * k)
  const plotGap = Math.floor(PLOT_GAP * k)

  const penCols = columns(w, top, penH, pens.length)
  const penRects: Partial<Record<AnimalId, Rect>> = Object.fromEntries(pens.map((a, i) => [a, penCols[i]]))
  const [barn, compost, sign] = columns(w, bottom - objH, objH)

  const fieldTop = top + penH + penGap
  const fieldH = bottom - objH - Math.round(OBJECT_GAP * k) - fieldTop
  const fieldW = Math.round(Math.min(w - 88, fieldH * 1.15))
  const field = { x: Math.round((w - fieldW) / 2), y: fieldTop, w: fieldW, h: fieldH }

  const cellW = Math.floor((fieldW - 2 * fieldPad - 2 * plotGap) / 3)
  const cellH = Math.floor((fieldH - 2 * fieldPad - 2 * plotGap) / 3)
  const plots: Rect[] = []
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      plots.push({ x: field.x + fieldPad + col * (cellW + plotGap), y: field.y + fieldPad + row * (cellH + plotGap), w: cellW, h: cellH })
    }
  }
  return { pens: penRects, plots, barn, compost, sign, field }
}

/** Tallest grown crop, in art pixels. */
const CROP_H = Math.max(...Object.values(PLANT_STAGES).flatMap((stages) => stages.map((s) => s.h)))

/**
 * Art-pixel size for the farm world: the shop's `framePx`, stepped down (in whole device pixels, so the
 * art stays crisp) until the tallest crop fits its plot cell. Only short screens step down.
 */
export function farmPx(framePx: number, dpr: number, L: FarmLayout): number {
  const cellH = L.plots[0].h
  let device = Math.max(1, Math.round(framePx * dpr))
  while (device > 1 && (CROP_H * device) / dpr > cellH) device--
  return device / dpr
}

/** Outer radius of the badge naming a growing crop, in its own pixels: room for the widest ingredient icon. */
export const BADGE_R = 11

/** Scale of the crop badge inside the farm world: about 0.6 of the art pixel, in whole device pixels so its icon stays crisp. */
export function badgeScale(px: number, dpr: number): number {
  const device = Math.max(1, Math.round(px * dpr))
  return Math.max(1, Math.round(device * 0.6)) / device
}
