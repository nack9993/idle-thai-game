import type { GameEvent, GameState } from '../core/types'

/** Moments the player should feel (and later hear). Sinks decide how each one is expressed. */
export type Cue =
  | 'tap' | 'cookStart' | 'dishReady' | 'serve' | 'buy' | 'unlock' | 'prestige' | 'visitor' | 'boost' | 'harvest'
  | 'plant' | 'feed' | 'open' | 'close' | 'coins' | 'deny' | 'boostEnd'

export type CueSink = (cue: Cue) => void

/** The same cue fired again within this window is dropped, so bursts don't blur together. */
export const THROTTLE_MS = 80

/**
 * Cues for events the player caused by tapping a station. A tap that did nothing
 * (no customer waiting) still gets a light acknowledgement.
 */
export function cuesFromTap(events: readonly GameEvent[]): Cue[] {
  const cues: Cue[] = []
  for (const e of events) {
    if (e.type === 'cookStarted') cues.push('cookStart')
    else if (e.type === 'served') cues.push('serve')
    else if (e.type === 'harvested') cues.push('harvest')
  }
  return cues.length ? cues : ['tap']
}

/**
 * Cues for events from the simulation tick. Chefs and the waiter work on their own,
 * so only a dish the player cooked by hand counts: it is now theirs to serve. A visitor
 * arriving always counts: their offer is only there for a while, and so does a boost running out.
 */
export function cuesFromTick(events: readonly GameEvent[], s: GameState): Cue[] {
  const cues: Cue[] = []
  for (const e of events) {
    if (e.type === 'dishReady' && !s.stations[e.stationId].hasChef && !s.hasWaiter) cues.push('dishReady')
    else if (e.type === 'visitorArrived') cues.push('visitor')
    else if (e.type === 'boostEnded') cues.push('boostEnd')
  }
  return cues
}

export class Feedback {
  private readonly sinks: CueSink[] = []
  private readonly lastAt = new Map<Cue, number>()

  constructor(private readonly now: () => number = () => performance.now()) {}

  add(sink: CueSink): void {
    this.sinks.push(sink)
  }

  emit(cue: Cue): void {
    const t = this.now()
    const last = this.lastAt.get(cue)
    if (last !== undefined && t - last < THROTTLE_MS) return
    this.lastAt.set(cue, t)
    for (const sink of this.sinks) sink(cue)
  }

  emitAll(cues: readonly Cue[]): void {
    for (const c of cues) this.emit(c)
  }
}

/** The app-wide hub: game code emits here, platform sinks (haptics, later sound) listen. */
export const feedback = new Feedback()
