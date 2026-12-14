import { BASE_OFFLINE_CAP_SEC, LOCATIONS, STATION_BY_ID, STATIONS } from './data'
import { D, Decimal } from './decimal'
import { cookSec, globalMultiplier, profitPerDish, spawnIntervalSec } from './economy'
import type { GameState } from './types'

export function offlineIncomePerSec(s: GameState): Decimal {
  if (!s.hasManager) return D(0)
  const unlocked = STATIONS.filter(({ id }) => s.stations[id].level > 0)
  const chefs = unlocked.filter(({ id }) => s.stations[id].hasChef)
  if (chefs.length === 0) return D(0)
  const profit = (id: (typeof STATIONS)[number]['id']) => profitPerDish(STATION_BY_ID[id], s.stations[id].level)
  const capacity = chefs.reduce(
    (sum, def) => sum.add(profit(def.id).div(cookSec(def, s.stations[def.id].level))),
    D(0),
  )
  const meanProfit = unlocked.reduce((sum, def) => sum.add(profit(def.id)), D(0)).div(unlocked.length)
  const demand = meanProfit.div(spawnIntervalSec(s)).mul(chefs.length / unlocked.length)
  return Decimal.min(capacity, demand).mul(globalMultiplier(s))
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
  const earned = offlineIncomePerSec(s).mul(seconds)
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
