/**
 * How a customer looks right now: which way they face and how they feel.
 * Pure functions, no Pixi, so the rules can be tested.
 */
import { type Emote, type Fidget, FIDGETS, type Mood, type View } from '../art/characters'
import { BASE_PATIENCE_SEC } from '../core/data'

/** Seconds of waiting before a customer gets bored, then annoyed. */
export const BORED_SEC = 15
export const ANGRY_SEC = 30

export interface Feeling {
  mood: Mood
  emote: Emote | null
}

/** Mood of a customer still in the queue. */
export function queueFeeling(waitedSec: number, dishReady: boolean): Feeling {
  if (dishReady) return { mood: 'excited', emote: 'excl' }
  if (waitedSec >= ANGRY_SEC) return { mood: 'angry', emote: 'anger' }
  if (waitedSec >= BORED_SEC) return { mood: 'bored', emote: 'dots' }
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

/** Seconds of plain waiting before a customer's `n`th fidget: 4–10 s, repeatable per customer. */
export function fidgetGap(seed: number, n: number): number {
  return 4 + (mixHash(seed * 131 + n * 7919) % 1000) / 1000 * 6
}

/** Which fidget comes `n`th. Bored and angry customers mostly tap their foot. */
export function pickFidget(seed: number, n: number, mood: Mood): Fidget {
  const r = mixHash(seed * 977 + n * 31 + 5)
  if ((mood === 'bored' || mood === 'angry') && r % 3 !== 0) return 'tap'
  return FIDGETS[r % FIDGETS.length]
}
