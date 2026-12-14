import { BASE_PATIENCE_SEC, BASE_SEATS, BASE_SPAWN_SEC, LOCATIONS, MILESTONES, STATIONS, UPGRADES } from './data'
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

export function maxTier(id: UpgradeId): number {
  return UPGRADES[id].tiers.length
}

/** Stat a decor item gives at `tier`; tier 0 gives nothing (0 for additive stats, 1 for multipliers). */
export function tierValue(id: UpgradeId, tier: number): number {
  if (tier <= 0) return id === 'promo' || id === 'tips' ? 1 : 0
  const t = UPGRADES[id].tiers
  return t[Math.min(tier, t.length) - 1].value
}

/** Cost of the next tier after `tier`; Infinity once maxed. */
export function upgradeCost(id: UpgradeId, tier: number): Decimal {
  const next = UPGRADES[id].tiers[tier]
  return next ? D(next.cost) : D(Infinity)
}

export function seatCapacity(state: GameState): number {
  return BASE_SEATS + tierValue('seats', state.upgrades.seats)
}

export function patienceSec(state: GameState): number {
  return BASE_PATIENCE_SEC + tierValue('shade', state.upgrades.shade)
}

/** Each unlocked dish brings its own stream of customers, so unlocking always adds income. */
export function spawnIntervalSec(state: GameState): number {
  const unlocked = STATIONS.filter(({ id }) => state.stations[id].level > 0).length
  return BASE_SPAWN_SEC / tierValue('promo', state.upgrades.promo) / Math.max(1, unlocked)
}

export function globalMultiplier(state: GameState): Decimal {
  return D(LOCATIONS[state.locationIndex].profitMultiplier)
    .mul(1 + 0.1 * state.stars)
    .mul(tierValue('tips', state.upgrades.tips))
}
