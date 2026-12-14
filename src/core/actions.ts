import { MANAGER_COST, STATION_BY_ID, WAITER_COST } from './data'
import { D, type Decimal } from './decimal'
import { levelCost, maxTier, upgradeCost } from './economy'
import { canPrestige, prestigeStarsFor } from './offline'
import { cleanShopName } from './shopName'
import { createInitialState } from './state'
import { serve, startCooking } from './tick'
import type { GameEvent, GameState, StationId, UpgradeId } from './types'

export function canAfford(s: GameState, cost: Decimal): boolean {
  return s.cash.gte(cost)
}

/** Pays `cost` if affordable. Returns whether it paid. */
function pay(s: GameState, cost: Decimal): boolean {
  if (!canAfford(s, cost)) return false
  s.cash = s.cash.sub(cost)
  return true
}

export function buyStationLevel(s: GameState, id: StationId): boolean {
  const st = s.stations[id]
  if (!pay(s, levelCost(STATION_BY_ID[id], st.level))) return false
  st.level += 1
  return true
}

export function hireChef(s: GameState, id: StationId): boolean {
  const st = s.stations[id]
  if (st.level === 0 || st.hasChef) return false
  if (!pay(s, D(STATION_BY_ID[id].chefCost))) return false
  st.hasChef = true
  return true
}

export function hireWaiter(s: GameState): boolean {
  if (s.hasWaiter || !pay(s, D(WAITER_COST))) return false
  s.hasWaiter = true
  return true
}

export function hireManager(s: GameState): boolean {
  if (s.hasManager || !pay(s, D(MANAGER_COST))) return false
  s.hasManager = true
  return true
}

export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const lvl = s.upgrades[id]
  if (lvl >= maxTier(id)) return false
  if (!pay(s, upgradeCost(id, lvl))) return false
  s.upgrades[id] = lvl + 1
  return true
}

/** Player tap: serve a ready dish, otherwise start cooking for a waiting customer. */
export function tapStation(s: GameState, id: StationId): GameEvent[] {
  if (s.stations[id].readyFor !== null) return serve(s, id)
  return startCooking(s, id)
}

export function renameShop(s: GameState, name: string): void {
  s.shopName = cleanShopName(name)
}

/**
 * Pays the next location's lease and moves there: keeps stars, lifetime earnings
 * and RNG seed; resets the run (cash left after the lease goes with it).
 */
export function prestige(s: GameState, nowMs: number): boolean {
  if (!canPrestige(s)) return false
  const keep = {
    stars: s.stars + prestigeStarsFor(s),
    lifetimeEarned: s.lifetimeEarned,
    locationIndex: s.locationIndex + 1,
    nextCustomerId: s.nextCustomerId,
    worldTimeSec: s.worldTimeSec,
    shopName: s.shopName,
    eventSeed: s.eventSeed,
  }
  Object.assign(s, createInitialState(nowMs, s.rngSeed), keep)
  return true
}
