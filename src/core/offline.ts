import { expireBoosts } from './boosts'
import { BASE_OFFLINE_CAP_SEC, LOCATIONS, STARTER_OFFLINE_CAP_SEC, MARKET_SHARE, STATION_BY_ID, STATIONS } from './data'
import { D, Decimal } from './decimal'
import { globalMultiplier, profitPerDish, steadyIncomePerSec } from './economy'
import { drawForDishes, farmhandOffline } from './farm'
import type { GameState } from './types'

export function offlineIncomePerSec(s: GameState): Decimal {
  return s.hasManager ? steadyIncomePerSec(s, true) : D(0)
}

export function offlineCapSec(s: GameState): number {
  return s.perks.starter ? STARTER_OFFLINE_CAP_SEC : BASE_OFFLINE_CAP_SEC
}

/** Draws the pantry units the gross income's dishes needed; returns the covered fraction. */
function drawIngredientsFor(s: GameState, plain: GameState, gross: Decimal): number {
  const chefs = STATIONS.filter(({ id }) => s.stations[id].level > 0 && s.stations[id].hasChef)
  if (chefs.length === 0) return 1
  const payout = chefs
    .reduce((sum, def) => sum.add(profitPerDish(STATION_BY_ID[def.id], s.stations[def.id].level)), D(0))
    .div(chefs.length)
    .mul(globalMultiplier(plain))
  return drawForDishes(s, gross.div(payout).toNumber())
}

export function applyOffline(s: GameState, nowMs: number): { seconds: number; earned: Decimal } {
  const elapsed = (nowMs - s.lastSavedAt) / 1000
  s.lastSavedAt = nowMs
  // The clock and the farmhand run for the whole gap; only income is capped.
  if (elapsed > 0) {
    if (s.farm.hasFarmhand) farmhandOffline(s, elapsed)
    s.worldTimeSec += elapsed
  }
  const seconds = elapsed > 0 ? Math.min(elapsed, offlineCapSec(s)) : 0
  // Boosts are for active play; offline earns at the plain rate.
  const plain = { ...s, boosts: {} }
  const gross = offlineIncomePerSec(plain).mul(seconds)
  const earned = gross.mul(1 - MARKET_SHARE * (1 - drawIngredientsFor(s, plain, gross)))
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
