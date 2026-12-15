/**
 * Customers drawn from an imported sprite sheet rather than built in code.
 * The frames come from tools/importSheet.ts; this file picks which one to show.
 * A sheet character has only a walk cycle: every other animation shows its standing frame,
 * and it has no moods, blinks or outfit swaps.
 */
import type { Anim, View } from './characters'
import type { Palette, Sprite } from './pixels'
import { grandma } from './sheets/grandma'
import { officeMan } from './sheets/officeMan'
import { uniBoy } from './sheets/uniBoy'
import { uniGirl } from './sheets/uniGirl'

export interface SheetCharacter {
  /** Width and height of every frame. */
  cell: number
  /** Row the feet stand on, the same in every frame. */
  footRow: number
  palette: Palette
  /** Index into `walk[view]` of the frame shown standing still. */
  stand: Record<View, number>
  /** The walk cycle per view, rows of palette keys. */
  walk: Record<View, readonly (readonly string[])[]>
}

export const SHEET_IDS = ['uniGirl', 'uniBoy', 'grandma', 'officeMan'] as const
export type SheetId = (typeof SHEET_IDS)[number]

export const SHEET_CUSTOMERS: Record<SheetId, SheetCharacter> = { uniGirl, uniBoy, grandma, officeMan }

/** Frames per second of the walk cycle. */
export const SHEET_WALK_FPS = 10

/** Index of the frame to show: the walk cycle while walking, else the standing frame. */
export function sheetFrameIndex(id: SheetId, view: View, anim: Anim, clockSec: number): number {
  const ch = SHEET_CUSTOMERS[id]
  if (anim !== 'walk') return ch.stand[view]
  return Math.floor(clockSec * SHEET_WALK_FPS) % ch.walk[view].length
}

const cache = new Map<string, Sprite>()

/** The sprite for one frame, cached so the same frame is always the same object. */
export function sheetSprite(id: SheetId, view: View, frame: number): Sprite {
  const key = `${id}:${view}:${frame}`
  let s = cache.get(key)
  if (!s) {
    const ch = SHEET_CUSTOMERS[id]
    s = { w: ch.cell, h: ch.cell, rows: ch.walk[view][frame] }
    cache.set(key, s)
  }
  return s
}
