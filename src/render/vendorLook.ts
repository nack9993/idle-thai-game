/**
 * What the vendor is doing right now. Pure functions, no Pixi, so the rules can be tested.
 */
import type { Emote, Mood, VendorAnim } from '../art/characters'

export interface StationWork {
  /** Centre of the station on the cart, art pixels. */
  x: number
  cooking: boolean
  ready: boolean
  hasChef: boolean
}

/**
 * Where the vendor should stand: a dish waiting to be served first, then a pot that is cooking.
 * Stations with their own chef look after themselves. Null means nothing needs the vendor.
 */
export function vendorTarget(stations: readonly StationWork[]): number | null {
  const mine = stations.filter((s) => !s.hasChef)
  return mine.find((s) => s.ready)?.x ?? mine.find((s) => s.cooking)?.x ?? null
}

export interface VendorState {
  moving: boolean
  /** Seconds left of a one-shot reaction. */
  serveSec: number
  cheerSec: number
  excitedSec: number
  /** Standing at a station that is cooking. */
  cooking: boolean
  queueEmpty: boolean
  /** Queue is nearly full. */
  busy: boolean
  clock: number
}

export interface VendorLook {
  anim: VendorAnim
  mood: Mood | undefined
  emote: Emote | null
}

/** Seconds between waves at passers-by when there are no customers, and how long a wave lasts. */
export const WAVE_EVERY = 6
export const WAVE_SEC = 1.5

export function vendorLook(s: VendorState): VendorLook {
  const emote: Emote | null = s.busy ? 'sweat' : null
  if (s.cheerSec > 0) return { anim: 'cheer', mood: 'excited', emote: 'note' }
  if (s.serveSec > 0) return { anim: 'serve', mood: 'happy', emote }
  if (s.moving) return { anim: 'walk', mood: s.excitedSec > 0 ? 'excited' : undefined, emote }
  if (s.cooking) return { anim: 'cook', mood: s.excitedSec > 0 ? 'excited' : undefined, emote }
  if (s.queueEmpty && s.clock % WAVE_EVERY < WAVE_SEC) return { anim: 'wave', mood: 'happy', emote: null }
  return { anim: 'idle', mood: s.excitedSec > 0 ? 'excited' : undefined, emote }
}

export interface AuntieSpot {
  /** Where she wants to be: the station she is serving, or her home spot. */
  goal: number
  /** Where she stands now. */
  at: number
  vendorX: number
  /** Room to keep from the vendor's centre on each side (wider on the wok side). */
  gapLeft: number
  gapRight: number
  min: number
  max: number
}

/**
 * Where the auntie (hired with the waiter) should walk. She never walks through the
 * vendor: she stays on her side of them and stops alongside when they are in the way,
 * and only changes sides when hers has no room left.
 */
export function auntieTarget(o: AuntieSpot): number {
  const clamp = (x: number) => Math.min(o.max, Math.max(o.min, x))
  const rightOk = o.vendorX + o.gapRight <= o.max
  const leftOk = o.vendorX - o.gapLeft >= o.min
  const useRight = o.at >= o.vendorX ? rightOk || !leftOk : rightOk && !leftOk
  const goal = clamp(o.goal)
  return clamp(useRight ? Math.max(goal, o.vendorX + o.gapRight) : Math.min(goal, o.vendorX - o.gapLeft))
}
