import { BOOST_SEC, CASH_BOOST_SEC, MARKET_SHARE, STATION_BY_ID, STATIONS, VISITOR_MAX_SEC, VISITOR_MIN_SEC, VISITOR_STAY_SEC } from './data'
import { D, Decimal } from './decimal'
import { globalMultiplier, profitPerDish, steadyIncomePerSec } from './economy'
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

/** Cash the rider brings: CASH_BOOST_SEC of steady income at market prices (pantry untouched), never less than 10 of the best dish. */
export function boostCashAmount(s: GameState): Decimal {
  const steady = steadyIncomePerSec(s, false).mul(CASH_BOOST_SEC).mul(1 - MARKET_SHARE)
  const best = STATIONS.filter(({ id }) => s.stations[id].level > 0).reduce(
    (max, def) => Decimal.max(max, profitPerDish(STATION_BY_ID[def.id], s.stations[def.id].level)),
    D(0),
  )
  return Decimal.max(steady, best.mul(globalMultiplier(s)).mul(10))
}

/** The player opened the visitor's offer: they wait until it is claimed or dismissed. */
export function engageVisitor(s: GameState): boolean {
  if (!s.visitor) return false
  s.visitor.engaged = true
  return true
}

/** The offer closed without a claim (e.g. the ad was skipped): the visitor waits out their stay again. */
export function releaseVisitor(s: GameState): void {
  if (s.visitor) s.visitor.engaged = false
}

/** The player turned the offer down: the visitor leaves now. */
export function dismissVisitor(s: GameState): GameEvent[] {
  if (!s.visitor) return []
  s.visitor = null
  scheduleNextVisitor(s)
  return [{ type: 'visitorLeft' }]
}

/** Takes the visitor's boost: cash at once, or a timed boost (re)started at BOOST_SEC. */
export function claimVisitor(s: GameState): GameEvent[] {
  if (!s.visitor) return []
  const boost = s.visitor.boost
  let cash: Decimal | null = null
  if (boost === 'cash') {
    cash = boostCashAmount(s)
    s.cash = s.cash.add(cash)
    s.lifetimeEarned = s.lifetimeEarned.add(cash)
    s.runEarned = s.runEarned.add(cash)
  } else s.boosts[boost] = BOOST_SEC
  s.visitor = null
  scheduleNextVisitor(s)
  return [{ type: 'boostClaimed', boost, cash }]
}

/**
 * Real time passed with the game closed or in the background: boosts and an unengaged
 * visitor run down by it. The wait for the next visitor only counts during play.
 */
export function expireBoosts(s: GameState, elapsedSec: number): void {
  if (elapsedSec <= 0) return
  for (const id of TIMED_BOOST_IDS) {
    const left = s.boosts[id]
    if (left === undefined) continue
    if (left - elapsedSec <= 1e-9) delete s.boosts[id]
    else s.boosts[id] = left - elapsedSec
  }
  if (s.visitor && !s.visitor.engaged) {
    s.visitor.remainingSec -= elapsedSec
    if (s.visitor.remainingSec <= 1e-9) {
      s.visitor = null
      scheduleNextVisitor(s)
    }
  }
}
