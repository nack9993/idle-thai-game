import {
  BASE_PANTRY_CAP, CROPS, INGREDIENT_IDS, locationIngredients, MARKET_SHARE, SELL_SHARE, STATIONS, FARM_UPGRADES, FARMHAND_COST, LOCATIONS, MAX_PLOTS, pensFor, PLOT_COSTS, RECIPES, START_PLOTS, dishFor,
} from './data'
import { D, type Decimal } from './decimal'
import { globalMultiplier, profitPerDish } from './economy'
import type { AnimalId, FarmUpgradeId, GameEvent, GameState, IngredientId, Recipe, StationDef, StationId } from './types'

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

/** Takes what the pantry has of a recipe and returns the units missing (bought at market). */
export function drawIngredients(s: GameState, r: Recipe): number {
  let missing = 0
  for (const [id, need] of Object.entries(r) as [IngredientId, number][]) {
    const taken = Math.min(need, s.pantry[id])
    s.pantry[id] -= taken
    missing += need - taken
  }
  return missing
}

export function harvest(s: GameState, i: number): GameEvent[] {
  const plot = s.farm.plots[i]
  if (!plot?.crop || !isRipe(s, i)) return []
  const crop = plot.crop
  const amount = addToPantry(s, crop, cropYield(s, crop))
  plot.crop = null
  s.farm.plantHarvests += 1
  return [{ type: 'harvested', from: { plot: i }, crop, amount }]
}

export function collectPen(s: GameState, a: AnimalId): GameEvent[] {
  if (!penReady(s, a)) return []
  const amount = addToPantry(s, a, cropYield(s, a))
  s.farm.pens[a].startedAtSec = null
  return [{ type: 'harvested', from: { pen: a }, crop: a, amount }]
}

/** What a tap harvests: one plot, one pen, or everything that is ready. */
export type HarvestSpot = { plot: number } | { pen: AnimalId } | 'all'

/**
 * What harvesting `spot` would throw away, when at least one crop there finds its shelf already full.
 * Null when every crop adds something, even if some of it spills over.
 */
export function harvestWaste(s: GameState, spot: HarvestSpot): Partial<Record<IngredientId, number>> | null {
  const crops: IngredientId[] = []
  s.farm.plots.forEach(({ crop }, i) => {
    if (crop && isRipe(s, i) && (spot === 'all' || ('plot' in spot && spot.plot === i))) crops.push(crop)
  })
  for (const a of Object.keys(s.farm.pens) as AnimalId[]) {
    if (penReady(s, a) && (spot === 'all' || ('pen' in spot && spot.pen === a))) crops.push(a)
  }
  const room: Partial<Record<IngredientId, number>> = {}
  const lost: Partial<Record<IngredientId, number>> = {}
  let full = false
  for (const id of crops) {
    const left = room[id] ?? Math.max(0, pantryCap(s) - s.pantry[id])
    const n = cropYield(s, id)
    if (left === 0) full = true
    if (n > left) lost[id] = (lost[id] ?? 0) + n - left
    room[id] = Math.max(0, left - n)
  }
  return full ? lost : null
}

/** What the pantry lists: this location's ingredients first, then leftovers still in stock from earlier menus. */
export function shownIngredients(s: GameState): IngredientId[] {
  const here = locationIngredients(s.locationIndex)
  return [...here, ...INGREDIENT_IDS.filter((id) => !here.includes(id) && s.pantry[id] > 0)]
}

/** Whether a recipe of an open station at the current location uses this ingredient. */
export function isInDemand(s: GameState, id: IngredientId): boolean {
  return STATIONS.some((def) => s.stations[def.id].level > 0 && (recipeFor(s, def.id)[id] ?? 0) > 0)
}

/** Whether the player may sow or feed this: only what an open dish at this location uses. */
export function canGrow(s: GameState, id: IngredientId): boolean {
  return isInDemand(s, id)
}

/** The first still-locked station here whose dish uses this ingredient; null when no dish here uses it. */
export function unlockingDish(s: GameState, id: IngredientId): StationId | null {
  const def = STATIONS.find((d) => s.stations[d.id].level === 0 && (recipeFor(s, d.id)[id] ?? 0) > 0)
  return def ? def.id : null
}

const isFull = (s: GameState, id: IngredientId) => s.pantry[id] >= pantryCap(s)

/** Something worth collecting now: the first ready pen here, else the first ripe plot, whose shelf has room. */
export function readyIngredient(s: GameState): IngredientId | null {
  const pen = pensFor(s.locationIndex).find((a) => penReady(s, a) && !isFull(s, a))
  return pen ?? s.farm.plots.find(({ crop }, i) => crop !== null && isRipe(s, i) && !isFull(s, crop))?.crop ?? null
}

/** A ripe plot the farmhand leaves alone because its ingredient's shelf is full. */
export function isPlotStuck(s: GameState, i: number): boolean {
  const crop = s.farm.plots[i]?.crop
  return s.farm.hasFarmhand && !!crop && isRipe(s, i) && isFull(s, crop)
}

/** A ready pen the farmhand leaves alone because its shelf is full. */
export function isPenStuck(s: GameState, a: AnimalId): boolean {
  return s.farm.hasFarmhand && penReady(s, a) && isFull(s, a)
}

/** The ingredients holding the farmhand up (plots first, then pens), each once. */
export function stuckIngredients(s: GameState): IngredientId[] {
  const ids = new Set<IngredientId>()
  s.farm.plots.forEach((plot, i) => {
    if (plot.crop && isPlotStuck(s, i)) ids.add(plot.crop)
  })
  for (const a of Object.keys(s.farm.pens) as AnimalId[]) if (isPenStuck(s, a)) ids.add(a)
  return [...ids]
}

/**
 * The farmhand: collects every ripe plot and ready pen, unless the shelf is full. It replants (restarts)
 * only what an open dish uses; anything else is left empty for the player to choose.
 */
export function farmhandPass(s: GameState): GameEvent[] {
  if (!s.farm.hasFarmhand) return []
  const events: GameEvent[] = []
  s.farm.plots.forEach((plot, i) => {
    const crop = plot.crop
    if (!crop || !isRipe(s, i) || isPlotStuck(s, i)) return
    events.push(...harvest(s, i))
    if (!isInDemand(s, crop)) return
    plot.crop = crop
    plot.plantedAtSec = s.worldTimeSec
  })
  for (const a of Object.keys(s.farm.pens) as AnimalId[]) {
    if (!penReady(s, a) || isPenStuck(s, a)) continue
    events.push(...collectPen(s, a))
    if (isInDemand(s, a)) s.farm.pens[a].startedAtSec = s.worldTimeSec
  }
  return events
}

/**
 * Takes the pantry units `dishes` dishes need, split evenly across the recipes of the chef-run open
 * stations. Returns the covered fraction (0..1) of the units needed; 1 when nothing is drawn.
 */
export function drawForDishes(s: GameState, dishes: number): number {
  const chefs = STATIONS.filter(({ id }) => s.stations[id].level > 0 && s.stations[id].hasChef)
  if (chefs.length === 0 || dishes <= 0) return 1
  const perStation = dishes / chefs.length
  let needed = 0
  let drawn = 0
  for (const def of chefs) {
    for (const [id, per] of Object.entries(recipeFor(s, def.id)) as [IngredientId, number][]) {
      const want = Math.floor(perStation * per)
      const taken = Math.min(want, s.pantry[id])
      s.pantry[id] -= taken
      needed += want
      drawn += taken
    }
  }
  return needed === 0 ? 1 : drawn / needed
}

/**
 * The farmhand's work over a closed-game gap: whole cycles of every planted plot and running pen.
 * A crop no open dish uses gives its first cycle only, then the plot (pen) is left empty.
 */
export function farmhandOffline(s: GameState, elapsedSec: number): void {
  if (!s.farm.hasFarmhand || elapsedSec <= 0) return
  const end = s.worldTimeSec + elapsedSec
  /** Harvests the finished cycles; returns the new start time, or null when it is left empty. */
  const run = (crop: IngredientId, startedAtSec: number): number | null => {
    const finished = Math.floor((end - startedAtSec) / CROPS[crop].growSec)
    if (finished < 1) return startedAtSec
    const keep = isInDemand(s, crop)
    const cycles = keep ? finished : 1
    addToPantry(s, crop, cycles * cropYield(s, crop))
    return keep ? startedAtSec + cycles * CROPS[crop].growSec : null
  }
  for (const plot of s.farm.plots) {
    if (!plot.crop) continue
    const next = run(plot.crop, plot.plantedAtSec)
    if (next === null) plot.crop = null
    else plot.plantedAtSec = next
  }
  for (const a of Object.keys(s.farm.pens) as AnimalId[]) {
    const pen = s.farm.pens[a]
    if (pen.startedAtSec !== null) pen.startedAtSec = run(a, pen.startedAtSec)
  }
}

/** Open stations whose dish at the current location uses this ingredient, with the units per dish. */
export function dishesUsing(s: GameState, id: IngredientId): { def: StationDef; units: number }[] {
  return STATIONS.filter((def) => s.stations[def.id].level > 0)
    .map((def) => ({ def, units: recipeFor(s, def.id)[id] ?? 0 }))
    .filter(({ units }) => units > 0)
}

/** Payout per recipe unit of an open station's dish, with every multiplier. */
function payoutPerUnit(s: GameState, def: StationDef): Decimal {
  return profitPerDish(def, s.stations[def.id].level).mul(globalMultiplier(s)).div(recipeUnits(recipeFor(s, def.id)))
}

/**
 * What one unit is worth: the market cut it saves in the best-paying open dish that uses it. An
 * ingredient no open dish uses is valued at the lowest-paying open dish. 0 with nothing open.
 */
export function unitValue(s: GameState, id: IngredientId): Decimal {
  const using = dishesUsing(s, id).map(({ def }) => payoutPerUnit(s, def))
  const open = STATIONS.filter((def) => s.stations[def.id].level > 0).map((def) => payoutPerUnit(s, def))
  if (using.length > 0) return using.reduce((a, b) => (b.gt(a) ? b : a)).mul(MARKET_SHARE)
  if (open.length > 0) return open.reduce((a, b) => (b.lt(a) ? b : a)).mul(MARKET_SHARE)
  return D(0)
}

/** Cash paid for selling `n` units from the pantry. */
export function sellPrice(s: GameState, id: IngredientId, n: number): Decimal {
  return unitValue(s, id).mul(SELL_SHARE).mul(Math.max(0, n))
}
