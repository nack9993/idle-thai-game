import {
  BASE_PANTRY_CAP, CROPS, FARM_UPGRADES, FARMHAND_COST, LOCATIONS, MAX_PLOTS, PLOT_COSTS, RECIPES, START_PLOTS, dishFor,
} from './data'
import { D, type Decimal } from './decimal'
import type { AnimalId, FarmUpgradeId, GameState, IngredientId, Recipe, StationId } from './types'

export function recipeFor(s: GameState, id: StationId): Recipe {
  return RECIPES[dishFor(s.locationIndex, id).id]
}

/** Total ingredient units one dish needs. */
export function recipeUnits(r: Recipe): number {
  return Object.values(r).reduce((sum, n) => sum + (n ?? 0), 0)
}

/** Stat of a farm upgrade at `tier` (tiers are totals); tier 0 returns `base`. */
function farmTierValue(id: FarmUpgradeId, tier: number, base: number): number {
  if (tier <= 0) return base
  const t = FARM_UPGRADES[id].tiers
  return t[Math.min(tier, t.length) - 1].value
}

export function pantryCap(s: GameState): number {
  return farmTierValue('barn', s.farm.barn, BASE_PANTRY_CAP)
}

export function cropYield(s: GameState, crop: IngredientId): number {
  return Math.round(CROPS[crop].yield * farmTierValue('fertilizer', s.farm.fertilizer, 1))
}

function progress(s: GameState, startedAtSec: number | null, crop: IngredientId): number {
  if (startedAtSec === null) return 0
  return Math.min(1, Math.max(0, (s.worldTimeSec - startedAtSec) / CROPS[crop].growSec))
}

export function plotProgress(s: GameState, i: number): number {
  const plot = s.farm.plots[i]
  return plot?.crop ? progress(s, plot.plantedAtSec, plot.crop) : 0
}

export function penProgress(s: GameState, a: AnimalId): number {
  return progress(s, s.farm.pens[a].startedAtSec, a)
}

export function isRipe(s: GameState, i: number): boolean {
  return s.farm.plots[i]?.crop != null && plotProgress(s, i) >= 1
}

export function penReady(s: GameState, a: AnimalId): boolean {
  return s.farm.pens[a].startedAtSec !== null && penProgress(s, a) >= 1
}

/** Ripe plots plus ready pens. */
export function ripeCount(s: GameState): number {
  const plots = s.farm.plots.filter((_, i) => isRipe(s, i)).length
  const pens = (Object.keys(s.farm.pens) as AnimalId[]).filter((a) => penReady(s, a)).length
  return plots + pens
}

/** Adds up to `n` to the pantry, clipped at the cap. Returns the amount actually added. */
export function addToPantry(s: GameState, id: IngredientId, n: number): number {
  const added = Math.max(0, Math.min(n, pantryCap(s) - s.pantry[id]))
  s.pantry[id] += added
  return added
}

const locationMultiplier = (s: GameState): number => LOCATIONS[s.locationIndex].profitMultiplier

export function farmUpgradeCost(s: GameState, id: FarmUpgradeId): Decimal {
  const next = FARM_UPGRADES[id].tiers[s.farm[id]]
  return next ? D(next.cost).mul(locationMultiplier(s)) : D(Infinity)
}

export function plotCost(s: GameState): Decimal {
  const base = s.farm.plots.length >= MAX_PLOTS ? undefined : PLOT_COSTS[s.farm.plots.length - START_PLOTS]
  return base === undefined ? D(Infinity) : D(base).mul(locationMultiplier(s))
}

export function farmhandCost(s: GameState): Decimal {
  return s.farm.hasFarmhand ? D(Infinity) : D(FARMHAND_COST).mul(locationMultiplier(s))
}
