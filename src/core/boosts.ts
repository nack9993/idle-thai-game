import { VISITOR_MAX_SEC, VISITOR_MIN_SEC, VISITOR_STAY_SEC } from './data'
import { nextRandom } from './rng'
import type { BoostId, GameEvent, GameState, TimedBoostId } from './types'

export const BOOST_IDS: readonly BoostId[] = ['income', 'rush', 'speed', 'cash']
export const TIMED_BOOST_IDS: readonly TimedBoostId[] = ['income', 'rush', 'speed']

export function isBoostId(x: unknown): x is BoostId {
  return typeof x === 'string' && (BOOST_IDS as readonly string[]).includes(x)
}

export function isTimedBoostId(x: unknown): x is TimedBoostId {
  return typeof x === 'string' && (TIMED_BOOST_IDS as readonly string[]).includes(x)
}

/** Visitor rolls get their own stream, so rngSeed (customer orders) is never advanced by them. */
export function initialEventSeed(seed: number): number {
  return (seed ^ 0x5bd1e995) >>> 0
}

function roll(s: GameState): number {
  const [r, next] = nextRandom(s.eventSeed)
  s.eventSeed = next
  return r
}

/** Sets the wait until the next visitor. */
export function scheduleNextVisitor(s: GameState): void {
  s.visitorTimerSec = VISITOR_MIN_SEC + roll(s) * (VISITOR_MAX_SEC - VISITOR_MIN_SEC)
}

/** Brings a visitor (a random kind unless given); nothing if one is already here. */
export function spawnVisitor(s: GameState, boost?: BoostId): GameEvent[] {
  if (s.visitor) return []
  const kind = boost ?? BOOST_IDS[Math.floor(roll(s) * BOOST_IDS.length)]
  s.visitor = { boost: kind, remainingSec: VISITOR_STAY_SEC, engaged: false }
  return [{ type: 'visitorArrived', boost: kind }]
}

/** Counts boosts down, sends an ignored visitor away, and brings the next one when due. */
export function tickBoosts(s: GameState, dt: number, events: GameEvent[]): void {
  for (const id of TIMED_BOOST_IDS) {
    const left = s.boosts[id]
    if (left === undefined) continue
    if (left - dt <= 1e-9) {
      delete s.boosts[id]
      events.push({ type: 'boostEnded', boost: id })
    } else s.boosts[id] = left - dt
  }

  if (s.visitor) {
    if (s.visitor.engaged) return
    s.visitor.remainingSec -= dt
    if (s.visitor.remainingSec <= 1e-9) {
      s.visitor = null
      scheduleNextVisitor(s)
      events.push({ type: 'visitorLeft' })
    }
    return
  }

  if (s.stations['som-tam'].level === 0) return
  s.visitorTimerSec -= dt
  if (s.visitorTimerSec <= 1e-9) events.push(...spawnVisitor(s))
}
