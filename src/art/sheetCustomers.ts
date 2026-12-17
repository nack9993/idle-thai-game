/**
 * Customers drawn from an imported sprite sheet rather than built in code.
 * The frames come from tools/importSheet.ts; this file picks which one to show.
 * A sheet character has a walk cycle and, if its sheet has one, a standing pose per view. Every other
 * animation shows the standing pose (else a standing frame picked from the walk), except the fidgets
 * drawn for it in sheetFidgets.ts, and it has no moods, blinks or outfit swaps.
 */
import type { Anim, View } from './characters'
import type { Palette, Sprite } from './pixels'
import { capGuy } from './sheets/capGuy'
import { grandma } from './sheets/grandma'
import { momKid } from './sheets/momKid'
import { officeMan } from './sheets/officeMan'
import { schoolBoy } from './sheets/schoolBoy'
import { schoolGirl } from './sheets/schoolGirl'
import { thaiGirl } from './sheets/thaiGirl'
import { uniBoy } from './sheets/uniBoy'
import { uniGirl } from './sheets/uniGirl'
import { visitorAuntie } from './sheets/visitorAuntie'
import { visitorGuide } from './sheets/visitorGuide'
import { visitorReviewer } from './sheets/visitorReviewer'
import { visitorRider } from './sheets/visitorRider'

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
  /** A drawn standing pose per view, shown whenever the character isn't walking. */
  idle?: Record<View, readonly string[]>
}

/** Sheets that walk in as customers. */
export const SHEET_IDS = ['uniGirl', 'uniBoy', 'grandma', 'officeMan', 'schoolBoy', 'schoolGirl', 'momKid', 'capGuy', 'thaiGirl'] as const
/** Sheets for the boost visitors, one per boost (see src/render/visitorLook.ts). */
export const VISITOR_SHEET_IDS = ['visitorReviewer', 'visitorGuide', 'visitorAuntie', 'visitorRider'] as const
export type SheetId = (typeof SHEET_IDS)[number] | (typeof VISITOR_SHEET_IDS)[number]

/** Sheets whose frames already show a child walking along, so no code-drawn kid is added. */
export const SHEETS_WITH_CHILD: ReadonlySet<SheetId> = new Set<SheetId>(['momKid'])

export const SHEET_CUSTOMERS: Record<SheetId, SheetCharacter> = {
  uniGirl,
  uniBoy,
  grandma,
  officeMan,
  schoolBoy,
  schoolGirl,
  momKid,
  capGuy,
  thaiGirl,
  visitorReviewer,
  visitorGuide,
  visitorAuntie,
  visitorRider,
}

/** Frames per second of the walk cycle. */
export const SHEET_WALK_FPS = 10

/** Frame index meaning the drawn standing pose (`idle`), not a frame of the walk. */
export const SHEET_IDLE_FRAME = -1

/** Index of the frame to show: the walk cycle while walking, else the standing pose. */
export function sheetFrameIndex(id: SheetId, view: View, anim: Anim, clockSec: number): number {
  const ch = SHEET_CUSTOMERS[id]
  if (anim !== 'walk') return ch.idle ? SHEET_IDLE_FRAME : ch.stand[view]
  return Math.floor(clockSec * SHEET_WALK_FPS) % ch.walk[view].length
}

const cache = new Map<string, Sprite>()

/** The sprite for one frame, cached so the same frame is always the same object. */
export function sheetSprite(id: SheetId, view: View, frame: number): Sprite {
  const key = `${id}:${view}:${frame}`
  let s = cache.get(key)
  if (!s) {
    const ch = SHEET_CUSTOMERS[id]
    const rows = frame === SHEET_IDLE_FRAME && ch.idle ? ch.idle[view] : ch.walk[view][frame]
    s = { w: ch.cell, h: ch.cell, rows }
    cache.set(key, s)
  }
  return s
}
