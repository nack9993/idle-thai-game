import { expireBoosts } from './boosts'
import { BASE_OFFLINE_CAP_SEC, LOCATIONS } from './data'
import { D, Decimal } from './decimal'
import { steadyIncomePerSec } from './economy'
import type { GameState } from './types'

export function offlineIncomePerSec(s: GameState): Decimal {
  return s.hasManager ? steadyIncomePerSec(s, true) : D(0)
}

export function offlineCapSec(_s: GameState): number {
  return BASE_OFFLINE_CAP_SEC
}

export function applyOffline(s: GameState, nowMs: number): { seconds: number; earned: Decimal } {
  const elapsed = (nowMs - s.lastSavedAt) / 1000
  s.lastSavedAt = nowMs
  // The clock keeps running for the whole gap; only income is capped.
  if (elapsed > 0) s.worldTimeSec += elapsed
  const seconds = elapsed > 0 ? Math.min(elapsed, offlineCapSec(s)) : 0
  // Boosts are for active play; offline earns at the plain rate.
  const earned = offlineIncomePerSec({ ...s, boosts: {} }).mul(seconds)
  expireBoosts(s, Math.max(0, elapsed))
  s.cash = s.cash.add(earned)
  s.lifetimeEarned = s.lifetimeEarned.add(earned)
  s.runEarned = s.runEarned.add(earned)
  return { seconds, earned }
}

/** Lease for the next location, or null at the last one. */
export function nextLeaseCost(s: GameState): number | null {
  return LOCATIONS[s.locationIndex + 1]?.leaseCost ?? null
}

/** 10 stars when the run earned exactly the next lease, growing with the square root of earnings beyond it. */
export function prestigeStarsFor(s: GameState): number {
  const lease = nextLeaseCost(s)
  if (lease === null) return 0
  return Math.floor(Math.sqrt(s.runEarned.div(lease).toNumber()) * 10)
}

/** Moving needs the next location's lease in cash on hand. */
export function canPrestige(s: GameState): boolean {
  const lease = nextLeaseCost(s)
  return lease !== null && s.cash.gte(lease)
}
