import { ALBUM_BONUS, STARTER_CHARACTERS } from './customers'
import { BASE_PATIENCE_SEC, MARKET_SHARE, BASE_SEATS, BASE_SPAWN_SEC, BOOST_FACTOR, LOCATIONS, MILESTONES, STATION_BY_ID, STATIONS, UPGRADES } from './data'
import { D, Decimal } from './decimal'
import type { GameState, StationDef, StationId, TimedBoostId, UpgradeId } from './types'

const SPEED_MILESTONE = MILESTONES[0]
const PROFIT_MILESTONES = MILESTONES.slice(1)

export function milestonesReached(level: number): number {
  return MILESTONES.filter((m) => m <= level).length
}

export function cookSec(def: StationDef, level: number): number {
  return level >= SPEED_MILESTONE ? def.baseCookSec / 2 : def.baseCookSec
}

export function boostActive(s: GameState, id: TimedBoostId): boolean {
  return (s.boosts[id] ?? 0) > 0
}

/** Cook time as played: cookSec, halved while the speed boost runs. */
export function cookSecFor(s: GameState, def: StationDef, level: number): number {
  const base = cookSec(def, level)
  return boostActive(s, 'speed') ? base / BOOST_FACTOR : base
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
  const base = BASE_SPAWN_SEC / tierValue('promo', state.upgrades.promo) / Math.max(1, unlocked)
  return boostActive(state, 'rush') ? base / BOOST_FACTOR : base
}

/** +ALBUM_BONUS per character met by opening a dish; the starters every game begins with add nothing. */
export function albumMultiplier(state: GameState): number {
  return 1 + ALBUM_BONUS * state.album.met.filter((c) => !STARTER_CHARACTERS.includes(c)).length
}

export function globalMultiplier(state: GameState): Decimal {
  return D(LOCATIONS[state.locationIndex].profitMultiplier)
    .mul(1 + 0.1 * state.stars)
    .mul(tierValue('tips', state.upgrades.tips))
    .mul(boostActive(state, 'income') ? BOOST_FACTOR : 1)
    .mul(state.perks.doubleIncome ? 2 : 1)
    .mul(albumMultiplier(state))
}

/**
 * Income per second of a shop running on its own: the lesser of what the cooks can make and what
 * customers order. With `chefsOnly`, only stations with a chef cook; otherwise every open one does.
 */
export function steadyIncomePerSec(s: GameState, chefsOnly: boolean): Decimal {
  return steadyRate(s, chefsOnly).income
}

/** Dishes per second such a shop sells: no more than the cooks make, nor than customers order. */
export function steadyDishesPerSec(s: GameState, chefsOnly: boolean): number {
  return steadyRate(s, chefsOnly).dishes
}

function steadyRate(s: GameState, chefsOnly: boolean): { income: Decimal; dishes: number } {
  const unlocked = STATIONS.filter(({ id }) => s.stations[id].level > 0)
  const cooks = chefsOnly ? unlocked.filter(({ id }) => s.stations[id].hasChef) : unlocked
  if (cooks.length === 0) return { income: D(0), dishes: 0 }
  const profit = (id: StationId) => profitPerDish(STATION_BY_ID[id], s.stations[id].level)
  const capacity = cooks.reduce((sum, def) => sum.add(profit(def.id).div(cookSec(def, s.stations[def.id].level))), D(0))
  const meanProfit = unlocked.reduce((sum, def) => sum.add(profit(def.id)), D(0)).div(unlocked.length)
  const demand = meanProfit.div(spawnIntervalSec(s)).mul(cooks.length / unlocked.length)
  // Limited on its own: cheap dishes can keep up with their customers while a pricey one does not.
  const cooked = cooks.reduce((sum, def) => sum + 1 / cookSec(def, s.stations[def.id].level), 0)
  const dishes = Math.min(cooked, cooks.length / unlocked.length / spawnIntervalSec(s))
  return { income: Decimal.min(capacity, demand).mul(globalMultiplier(s)), dishes }
}

/** Share of the payout kept when `marketUnits` of a recipe's units were bought at market. */
export function marketFactor(marketUnits: number, recipeUnits: number): number {
  return 1 - (MARKET_SHARE * marketUnits) / recipeUnits
}
