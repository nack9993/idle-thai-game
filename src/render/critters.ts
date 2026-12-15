/**
 * Farm animals roaming their pens. Visual only: no sim state, nothing saved. Pure, so it can be
 * tested without Pixi; positions are in whatever units the box is given in (the scene uses CSS px).
 */
import { nextRandom } from '../core/rng'
import type { AnimalId } from '../core/types'
import type { Rect } from './layout'

export interface Critter {
  /** Where it is headed (or stands, when not walking). */
  x: number
  y: number
  /** 1 = facing right (the sprites' native way), -1 = left. */
  face: 1 | -1
  mode: 'walk' | 'idle' | 'peck'
  /** When the current action ends and the next one is picked. */
  untilSec: number
  /** Where the current walk started, and when. */
  fromX: number
  fromY: number
  startSec: number
}

export const herdSize: Record<AnimalId, number> = { pork: 2, poultry: 3, shrimp: 3, oyster: 3, duck: 3, crab: 2 }

/** Furthest one walk goes from where it stands. */
const STEP_X = 46
const STEP_Y = 26
const WALK_CHANCE = 0.55
const PECK_CHANCE = 0.15
const PECK_SEC = 1
const IDLE_MIN_SEC = 0.6
const IDLE_MAX_SEC = 2
/** Shortest walk, so a near-zero step still reads as a step rather than a twitch. */
const MIN_WALK_SEC = 0.2

/**
 * How each animal moves. `speed`: walking speed (shrimp swim faster than pigs and chickens walk).
 * `swims`: swimmers paddle (animate) while idle and never stop to peck.
 */
export const CRITTER: Record<AnimalId, { speed: number; swims: boolean }> = {
  pork: { speed: 35, swims: false },
  poultry: { speed: 35, swims: false },
  shrimp: { speed: 50, swims: true },
  oyster: { speed: 10, swims: true },
  duck: { speed: 35, swims: false },
  crab: { speed: 30, swims: false },
}

export function critterSpeed(a: AnimalId): number {
  return CRITTER[a].speed
}

export function critterPecks(a: AnimalId): boolean {
  return !CRITTER[a].swims
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** A seeded stream of [0,1) values (mulberry32). */
export function seededRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    const [v, next] = nextRandom(s)
    s = next
    return v
  }
}

export function spawnHerd(a: AnimalId, box: Rect, seed: number): Critter[] {
  const rand = seededRandom(seed)
  return Array.from({ length: herdSize[a] }, () => {
    const x = box.x + rand() * box.w
    const y = box.y + rand() * box.h
    // Staggered first moves, so the herd doesn't start walking in lockstep.
    return { x, y, face: rand() < 0.5 ? -1 : 1, mode: 'idle', untilSec: rand() * 1.5, fromX: x, fromY: y, startSec: 0 } satisfies Critter
  })
}

/** Picks the next action once the current one is over: walk, peck, or stand. */
export function stepCritter(c: Critter, box: Rect, nowSec: number, rand: () => number, canPeck: boolean, speed = 35): void {
  if (nowSec < c.untilSec) return
  c.fromX = c.x
  c.fromY = c.y
  c.startSec = nowSec
  const r = rand()
  if (r < WALK_CHANCE) {
    const nx = clamp(c.x + (rand() * 2 - 1) * STEP_X, box.x, box.x + box.w)
    const ny = clamp(c.y + (rand() * 2 - 1) * STEP_Y, box.y, box.y + box.h)
    if (nx !== c.x) c.face = nx > c.x ? 1 : -1
    c.mode = 'walk'
    c.x = nx
    c.y = ny
    c.untilSec = nowSec + Math.max(MIN_WALK_SEC, Math.hypot(nx - c.fromX, ny - c.fromY) / speed)
  } else if (r < WALK_CHANCE + PECK_CHANCE && canPeck) {
    c.mode = 'peck'
    c.untilSec = nowSec + PECK_SEC
  } else {
    c.mode = 'idle'
    c.untilSec = nowSec + IDLE_MIN_SEC + rand() * (IDLE_MAX_SEC - IDLE_MIN_SEC)
  }
}

/** Where the critter is drawn now: part way along its walk, else where it stands. */
export function critterPos(c: Critter, nowSec: number): { x: number; y: number } {
  if (c.mode !== 'walk' || nowSec >= c.untilSec) return { x: c.x, y: c.y }
  const t = clamp((nowSec - c.startSec) / (c.untilSec - c.startSec), 0, 1)
  return { x: c.fromX + (c.x - c.fromX) * t, y: c.fromY + (c.y - c.fromY) * t }
}
