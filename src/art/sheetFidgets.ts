/**
 * Fidgets drawn for sheet customers: short one-shot moves they play while queuing, seen from behind
 * because that is how they face the cart. Frames come from tools/importFidget.ts; a character with no
 * entry here just stands still.
 */
import type { Fidget } from './characters'
import type { Palette, Sprite } from './pixels'
import type { SheetId } from './sheetCustomers'
import { capGuyFixCap } from './sheets/capGuyFixCap'
import { grandmaBackache } from './sheets/grandmaBackache'
import { momKidPatHead } from './sheets/momKidPatHead'
import { officeManCheckWatch } from './sheets/officeManCheckWatch'
import { schoolBoyHop } from './sheets/schoolBoyHop'
import { schoolGirlTiptoe } from './sheets/schoolGirlTiptoe'
import { thaiGirlHairFlick } from './sheets/thaiGirlHairFlick'
import { uniBoyBackpack } from './sheets/uniBoyBackpack'
import { uniGirlStretch } from './sheets/uniGirlStretch'

export interface SheetFidgetArt {
  palette: Palette
  /** Back-view frames, rows of palette keys, same cell and foot row as the character's walk. */
  frames: readonly (readonly string[])[]
}

/** Frame order and how long each is held, in seconds. Starts and ends next to the standing pose. */
type Timing = readonly (readonly [frame: number, sec: number])[]

/** Arms up, over the head, held leaning to one side, then back down the same way. */
const STRETCH: Timing = [[0, 0.17], [1, 0.17], [2, 0.35], [3, 0.5], [2, 0.17], [1, 0.17], [0, 0.17]]

/** Hand to the sore lower back, three thumps, a long lean into it, hand down. */
const BACKACHE: Timing = [[0, 0.2], [1, 0.22], [2, 0.14], [1, 0.16], [2, 0.14], [1, 0.16], [2, 0.14], [1, 0.16], [3, 0.7], [1, 0.2], [0, 0.2]]

/** A long look at the wristwatch, then rubbing the back of the neck. */
const CHECK_WATCH: Timing = [[0, 0.2], [1, 0.9], [0, 0.15], [2, 0.25], [3, 0.22], [2, 0.22], [3, 0.22], [2, 0.22], [0, 0.15]]

/** Hands to the straps, two shrugs to settle the backpack. */
const BACKPACK: Timing = [[0, 0.25], [1, 0.18], [2, 0.16], [0, 0.14], [1, 0.18], [2, 0.16], [0, 0.35]]

/** Lifts the cap and works it back on. */
const FIX_CAP: Timing = [[0, 0.15], [1, 0.2], [2, 0.35], [3, 0.3], [1, 0.22], [3, 0.22], [1, 0.22], [0, 0.15]]

/** Two strokes through the hair, then a flick that swings it. */
const HAIR_FLICK: Timing = [[0, 0.25], [1, 0.3], [0, 0.22], [1, 0.3], [2, 0.22], [3, 0.3]]

/** Crouch, up, land, twice. */
const HOP: Timing = [[0, 0.14], [1, 0.08], [2, 0.16], [1, 0.08], [3, 0.12], [0, 0.12], [1, 0.08], [2, 0.16], [1, 0.08], [3, 0.14], [0, 0.12]]

/** Up on tiptoe to look past the queue on one side, then the other. */
const TIPTOE: Timing = [[0, 0.15], [1, 0.18], [2, 0.6], [1, 0.15], [0, 0.12], [3, 0.6], [0, 0.15]]

/** Hand on the child's head while the child sways. */
const PAT_HEAD: Timing = [[0, 0.22], [1, 0.22], [2, 0.25], [1, 0.2], [3, 0.25], [1, 0.2], [2, 0.25], [1, 0.2], [0, 0.2]]

/** Drawn moves per character, each filed under the closest code-drawn fidget: that is what the queue asks for. */
export const SHEET_FIDGETS: Partial<Record<SheetId, Partial<Record<Fidget, { art: SheetFidgetArt; timing: Timing }>>>> = {
  uniGirl: { stretch: { art: uniGirlStretch, timing: STRETCH } },
  uniBoy: { stretch: { art: uniBoyBackpack, timing: BACKPACK } },
  grandma: { stretch: { art: grandmaBackache, timing: BACKACHE } },
  officeMan: { watch: { art: officeManCheckWatch, timing: CHECK_WATCH } },
  schoolBoy: { hop: { art: schoolBoyHop, timing: HOP } },
  schoolGirl: { peek: { art: schoolGirlTiptoe, timing: TIPTOE } },
  momKid: { scratch: { art: momKidPatHead, timing: PAT_HEAD } },
  capGuy: { scratch: { art: capGuyFixCap, timing: FIX_CAP } },
  thaiGirl: { scratch: { art: thaiGirlHairFlick, timing: HAIR_FLICK } },
}

/** The fidgets a sheet character has drawn frames for. */
export function drawnFidgets(id: SheetId): readonly Fidget[] {
  return Object.keys(SHEET_FIDGETS[id] ?? {}) as Fidget[]
}

/** Seconds the drawn fidget takes to play once, or null if this character has no frames for it. */
export function sheetFidgetSec(id: SheetId, fidget: Fidget): number | null {
  const f = SHEET_FIDGETS[id]?.[fidget]
  return f ? f.timing.reduce((t, [, sec]) => t + sec, 0) : null
}

const cache = new Map<string, Sprite>()

/** The frame showing `clockSec` into a fidget, or null if there are no frames. Past the end it holds the last. */
export function sheetFidgetFrame(id: SheetId, fidget: Fidget, clockSec: number): { key: string; sprite: Sprite; palette: Palette } | null {
  const f = SHEET_FIDGETS[id]?.[fidget]
  if (!f) return null
  let left = clockSec
  const [frame] = f.timing.find(([, sec]) => (left -= sec) < 0) ?? f.timing[f.timing.length - 1]
  const key = `${id}:${fidget}:${frame}`
  let sprite = cache.get(key)
  if (!sprite) {
    const rows = f.art.frames[frame]
    sprite = { w: rows[0].length, h: rows.length, rows }
    cache.set(key, sprite)
  }
  return { key, sprite, palette: f.art.palette }
}
