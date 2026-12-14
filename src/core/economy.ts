import { BASE_SEATS, BASE_SPAWN_SEC, LOCATIONS, MILESTONES, STATIONS, UPGRADES } from './data'
import { D, type Decimal } from './decimal'
import type { GameState, StationDef, UpgradeId } from './types'

const SPEED_MILESTONE = MILESTONES[0]
const PROFIT_MILESTONES = MILESTONES.slice(1)

export function milestonesReached(level: number): number {
  return MILESTONES.filter((m) => m <= level).length
}

export function cookSec(def: StationDef, level: number): number {
  return level >= SPEED_MILESTONE ? def.baseCookSec / 2 : def.baseCookSec
}

export function profitPerDish(def: StationDef, level: number): Decimal {
  const doublings = PROFIT_MILESTONES.filter((m) => m <= level).length
  return D(def.baseProfit).mul(level).mul(2 ** doublings)
}

/** Cost to go from `level` to `level + 1`; level 0 → 1 is the unlock. */
export function levelCost(def: StationDef, level: number): Decimal {
  if (level === 0) return D(def.unlockCost)
  return D(def.baseLevelCost).mul(D(def.levelCostGrowth).pow(level - 1))
}

export function upgradeCost(id: UpgradeId, level: number): Decimal {
  const u = UPGRADES[id]
  return D(u.baseCost).mul(D(u.growth).pow(level))
}

export function seatCapacity(state: GameState): number {
  return BASE_SEATS + state.upgrades.seats
}

/** Each unlocked dish brings its own stream of customers, so unlocking always adds income. */
export function spawnIntervalSec(state: GameState): number {
  const unlocked = STATIONS.filter(({ id }) => state.stations[id].level > 0).length
  return BASE_SPAWN_SEC / (1 + 0.25 * state.upgrades.promo) / Math.max(1, unlocked)
}

export function globalMultiplier(state: GameState): Decimal {
  return D(LOCATIONS[state.locationIndex].profitMultiplier)
    .mul(1 + 0.1 * state.stars)
    .mul(1 + 0.1 * state.upgrades.tips)
}
