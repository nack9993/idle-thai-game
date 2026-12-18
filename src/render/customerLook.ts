/**
 * How a customer looks right now: which way they face and how they feel.
 * Pure functions, no Pixi, so the rules can be tested.
 */
import { CHILD_HAIRS, CHILD_OUTFITS, type ChildHair, type Emote, type Fidget, type Gear, type Hair, type Mood, type View } from '../art/characters'
import { SHEETS_WITH_CHILD, type SheetId } from '../art/sheetCustomers'
import type { ArchetypeId, CharacterId } from '../core/customers'
import { BASE_PATIENCE_SEC } from '../core/data'

/** Seconds of waiting before a customer gets bored, then annoyed. */
export const BORED_SEC = 15
export const ANGRY_SEC = 30

export interface Feeling {
  mood: Mood
  emote: Emote | null
}

/** Mood of a customer still in the queue. Food lovers light up with a heart when their dish is ready. */
export function queueFeeling(waitedSec: number, dishReady: boolean, archetype?: ArchetypeId): Feeling {
  if (dishReady) return { mood: 'excited', emote: archetype === 'foodie' ? 'heart' : 'excl' }
  if (waitedSec >= ANGRY_SEC) return { mood: 'angry', emote: 'anger' }
  if (waitedSec >= BORED_SEC) return { mood: 'bored', emote: null }
  return { mood: 'neutral', emote: null }
}

/** Facing for a move of (dx, dy) art pixels. Mostly-sideways moves show the side view. */
export function facingFor(dx: number, dy: number): View {
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right'
  return dy < 0 ? 'back' : 'front'
}

/**
 * Queuing customers face the cart (back view) but now and then glance sideways,
 * so their face and mood show. Returns the view at time `t` for customer `seed`.
 */
export function queueView(t: number, seed: number): View {
  const period = 5 + (seed % 4)
  const phase = (t + (seed % 97) * 0.37) % period
  if (phase < period - 1.2) return 'back'
  return seed % 2 ? 'left' : 'right'
}

export type PatienceTone = 'ok' | 'low' | 'critical'

/** Patience left, 1 (just arrived) to 0 (walking out). */
export function patienceLeft(waitedSec: number, maxSec: number = BASE_PATIENCE_SEC): number {
  return Math.max(0, Math.min(1, 1 - waitedSec / maxSec))
}

/** Colour band of the patience bar; critical also blinks. */
export function patienceTone(left: number): PatienceTone {
  if (left > 0.5) return 'ok'
  if (left > 0.2) return 'low'
  return 'critical'
}

function mixHash(n: number): number {
  let x = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  return (x ^ (x >>> 16)) >>> 0
}

/** How an archetype idles in the queue: its fidgets and how long it stands still between them. */
interface IdleStyle {
  fidgets: readonly Fidget[]
  /** Shortest and longest gap between fidgets, seconds. */
  gap: readonly [number, number]
}

/** Customers without an archetype (previews) idle the original way. */
const DEFAULT_IDLE: IdleStyle = { fidgets: ['scratch', 'stretch', 'peek', 'tap'], gap: [4, 10] }

export const IDLE_STYLES: Record<ArchetypeId, IdleStyle> = {
  // In a hurry: checks the watch, taps a foot, and soon.
  office: { fidgets: ['watch', 'tap', 'watch'], gap: [3, 7] },
  // Peeks round the queue at the menu board.
  student: { fidgets: ['peek', 'scratch', 'peek'], gap: [4, 9] },
  // At home here: a slow stretch now and then.
  local: { fidgets: ['stretch', 'scratch'], gap: [7, 14] },
  // Can't wait for the food.
  foodie: { fidgets: ['hop', 'peek', 'hop'], gap: [4, 9] },
  family: { fidgets: ['scratch', 'stretch', 'peek'], gap: [5, 11] },
}

const idleStyle = (archetype?: ArchetypeId): IdleStyle => (archetype ? IDLE_STYLES[archetype] : DEFAULT_IDLE)

/** Seconds of plain waiting before a customer's `n`th fidget, repeatable per customer. */
export function fidgetGap(seed: number, n: number, archetype?: ArchetypeId): number {
  const [lo, hi] = idleStyle(archetype).gap
  return lo + (mixHash(seed * 131 + n * 7919) % 1000) / 1000 * (hi - lo)
}

/**
 * Which fidget comes `n`th. Bored and angry customers mostly tap their foot.
 * `drawn` lists the fidgets a sheet character has frames for; if it has any, only those are picked.
 */
export function pickFidget(seed: number, n: number, mood: Mood, archetype?: ArchetypeId, drawn: readonly Fidget[] = []): Fidget {
  const r = mixHash(seed * 977 + n * 31 + 5)
  if ((mood === 'bored' || mood === 'angry') && r % 3 !== 0 && (drawn.length === 0 || drawn.includes('tap'))) return 'tap'
  const pool = drawn.length > 0 ? drawn : idleStyle(archetype).fidgets
  return pool[r % pool.length]
}

/** The looks an archetype can wear: outfit indices into CUSTOMER_OUTFITS, hairstyles, gear. */
interface LookSet {
  outfits: readonly number[]
  hairs: readonly Hair[]
  gears: readonly Gear[]
}

export const ARCHETYPE_LOOKS: Record<ArchetypeId, LookSet> = {
  office: { outfits: [1, 6, 7, 8], hairs: ['short', 'ponytail', 'long'], gears: ['tie'] },
  student: { outfits: [9, 10, 11], hairs: ['bowl', 'short', 'ponytail'], gears: ['backpack'] },
  local: { outfits: [2, 12, 13], hairs: ['short', 'long', 'bowl'], gears: ['plain'] },
  foodie: { outfits: [0, 3, 4, 5], hairs: ['ponytail', 'bowl', 'long'], gears: ['backpack', 'plain'] },
  family: { outfits: [14, 15, 2], hairs: ['long', 'short', 'ponytail'], gears: ['plain'] },
}

export interface CustomerLook {
  outfit: number
  hair: Hair
  gear: Gear
  /** A kid walks alongside (families only); index into CHILD_OUTFITS, else null. */
  child: { outfit: number; hair: ChildHair } | null
  /** Drawn from an imported sprite sheet instead of in code; outfit, hair and gear then go unused. */
  sheet: SheetId | null
}

/** Sheet characters an archetype can show up as, and how often (1 in `every` visits). */
export const ARCHETYPE_SHEETS: Partial<Record<ArchetypeId, { ids: readonly SheetId[]; every: number }>> = {
  // Every office worker is drawn from the sheet; the code-drawn office looks are no longer used.
  office: { ids: ['officeMan'], every: 1 },
  // Every student comes from a sheet too: a schoolboy, a schoolgirl or one of the two university students.
  student: { ids: ['schoolBoy', 'schoolGirl', 'uniGirl', 'uniBoy'], every: 1 },
  // Locals, foodies and families are all sheet characters as well; no code-drawn customer is left.
  local: { ids: ['grandma', 'capGuy'], every: 1 },
  foodie: { ids: ['capGuy', 'thaiGirl'], every: 1 },
  family: { ids: ['momKid'], every: 1 },
}

/**
 * How a customer looks for this visit: their character's sheet when they have one, else a sheet
 * picked from their archetype by their appearance seed (previews and tests).
 */
export function archetypeLook(archetype: ArchetypeId, appearanceSeed: number, character?: CharacterId): CustomerLook {
  const set = ARCHETYPE_LOOKS[archetype]
  const h = mixHash(appearanceSeed)
  const pick = <T,>(xs: readonly T[], shift: number): T => xs[(h >>> shift) % xs.length]
  const sheet = character ?? sheetFor(archetype, appearanceSeed)
  const withKid = archetype === 'family' && !(sheet && SHEETS_WITH_CHILD.has(sheet))
  return {
    outfit: set.outfits[appearanceSeed % set.outfits.length],
    hair: pick(set.hairs, 0),
    gear: pick(set.gears, 11),
    child: withKid ? { outfit: (h >>> 7) % CHILD_OUTFITS.length, hair: pick(CHILD_HAIRS, 19) } : null,
    sheet,
  }
}

function sheetFor(archetype: ArchetypeId, appearanceSeed: number): SheetId | null {
  const set = ARCHETYPE_SHEETS[archetype]
  if (!set) return null
  const h = mixHash(appearanceSeed * 0x9e37 + 0x51)
  return h % set.every === 0 ? set.ids[(h >>> 8) % set.ids.length] : null
}
