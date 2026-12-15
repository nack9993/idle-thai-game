/**
 * Farm screen layout for a portrait phone, in CSS pixels: a row of three pens on top, the 3×3
 * field in the middle and the barn / compost / hiring sign row just above the overlay's seed bar.
 * Pure, so the scene (art) and the overlay (labels) can share it.
 */
import type { AnimalId } from '../core/types'
import { type Rect, uiZoom } from './layout'

export interface FarmLayout {
  pens: Record<AnimalId, Rect>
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
 * Where FarmHud puts its pantry board and seed bar, in HUD units (CSS px before the HUD's
 * `--ui-zoom` scale), measured from the safe-area edges. FarmHud styles both boxes from these,
 * so the scene's reserved bands and the overlay can't drift apart.
 */
export const FARM_OVERLAY = {
  pantryTop: 68,
  pantryH: 66,
  seedBarBottom: 108,
  seedBarH: 56,
} as const

/** Clear space between the pantry board and the pens. */
const TOP_GAP = 8
/** Clear space between the building labels and the seed bar. */
const BOTTOM_GAP = 36

/** Screen bands (CSS px) the overlay covers at the top and bottom; the farm is laid out between them. */
export function overlayBands(w: number, h: number, insets: Insets = NO_INSETS): { top: number; bottom: number } {
  const z = uiZoom(w, h)
  return {
    top: insets.top + (FARM_OVERLAY.pantryTop + FARM_OVERLAY.pantryH) * z,
    bottom: insets.bottom + (FARM_OVERLAY.seedBarBottom + FARM_OVERLAY.seedBarH) * z,
  }
}

const SIDE = 14
const COL_GAP = 10
/** Between the pens and the field: the harvest-all button sits here. */
const PEN_GAP = 26
const OBJECT_GAP = 8
const FIELD_PAD = 10
const PLOT_GAP = 8

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Three equal columns across the screen, as used by the pen row and the building row. */
function columns(w: number, y: number, h: number): Rect[] {
  const colW = Math.floor((w - 2 * SIDE - 2 * COL_GAP) / 3)
  const x0 = Math.round((w - (3 * colW + 2 * COL_GAP)) / 2)
  return [0, 1, 2].map((i) => ({ x: x0 + i * (colW + COL_GAP), y, w: colW, h }))
}

export function farmLayout(w: number, h: number, insets: Insets = NO_INSETS): FarmLayout {
  const bands = overlayBands(w, h, insets)
  const top = Math.ceil(bands.top + TOP_GAP)
  const bottom = Math.floor(h - bands.bottom - BOTTOM_GAP)
  const avail = bottom - top
  const penH = Math.round(clamp(avail * 0.21, 96, 132))
  const objH = Math.round(clamp(avail * 0.2, 96, 124))
  const [pork, seafood, poultry] = columns(w, top, penH)
  const [barn, compost, sign] = columns(w, bottom - objH, objH)

  const fieldTop = top + penH + PEN_GAP
  const fieldH = bottom - objH - OBJECT_GAP - fieldTop
  const fieldW = Math.round(Math.min(w - 88, fieldH * 1.15))
  const field = { x: Math.round((w - fieldW) / 2), y: fieldTop, w: fieldW, h: fieldH }

  const cellW = Math.floor((fieldW - 2 * FIELD_PAD - 2 * PLOT_GAP) / 3)
  const cellH = Math.floor((fieldH - 2 * FIELD_PAD - 2 * PLOT_GAP) / 3)
  const plots: Rect[] = []
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      plots.push({ x: field.x + FIELD_PAD + col * (cellW + PLOT_GAP), y: field.y + FIELD_PAD + row * (cellH + PLOT_GAP), w: cellW, h: cellH })
    }
  }
  return { pens: { pork, seafood, poultry }, plots, barn, compost, sign, field }
}
