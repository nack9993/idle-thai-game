import {
  BASE_PANTRY_CAP, CROPS, INGREDIENT_IDS, LEVEL_COST_MULT, locationIngredients, MARKET_SHARE, MAX_FARM_LEVEL, SELL_SHARE, STATIONS, STORE_CYCLES,
  FARM_UPGRADES, FARMHAND_COST, LOCATIONS, pensFor, plotsFor, RECIPES, dishFor,
} from './data'
import { D, type Decimal } from './decimal'
import { globalMultiplier, profitPerDish } from './economy'
import type { AnimalId, FarmUpgradeId, GameEvent, GameState, IngredientId, PlantId, Recipe, StationDef, StationId } from './types'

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

/** A plot or a pen. */
export type FarmSpot = { plot: number } | { pen: AnimalId }

interface Producer { crop: IngredientId; level: number; startedAtSec: number }

/** What a spot holds: its ingredient, level and cycle start; null when nothing was bought there. */
function producer(s: GameState, spot: FarmSpot): Producer | null {
  if ('plot' in spot) {
    const p = s.farm.plots[spot.plot]
    return p?.crop && p.level > 0 ? { crop: p.crop, level: p.level, startedAtSec: p.startedAtSec } : null
  }
  const pen = s.farm.pens[spot.pen]
  return pen && pen.level > 0 ? { crop: spot.pen, level: pen.level, startedAtSec: pen.startedAtSec } : null
}

function setStart(s: GameState, spot: FarmSpot, sec: number): void {
  if ('plot' in spot) s.farm.plots[spot.plot].startedAtSec = sec
  else s.farm.pens[spot.pen].startedAtSec = sec
}

/** Whole cycles finished since the start, uncapped. */
const rawCycles = (s: GameState, p: Producer): number =>
  Math.floor(Math.max(0, s.worldTimeSec - p.startedAtSec) / CROPS[p.crop].growSec)

/** Units a spot can hold before it stops growing. */
export const pileCap = (level: number): number => STORE_CYCLES * level

/** Units waiting on a plant (animal): finished cycles, capped at STORE_CYCLES, times its level. */
export function pileOf(s: GameState, spot: FarmSpot): number {
  const p = producer(s, spot)
  return p ? Math.min(STORE_CYCLES, rawCycles(s, p)) * p.level : 0
}

/** Whether the pile is full, so growing has stopped until it is collected. */
export function pileFull(s: GameState, spot: FarmSpot): boolean {
  const p = producer(s, spot)
  return !!p && rawCycles(s, p) >= STORE_CYCLES
}

/** Progress (0..1) of the cycle under way; 1 while the pile is full, 0 with nothing bought. */
export function cycleProgress(s: GameState, spot: FarmSpot): number {
  const p = producer(s, spot)
  if (!p) return 0
  if (rawCycles(s, p) >= STORE_CYCLES) return 1
  const grow = CROPS[p.crop].growSec
  return (Math.max(0, s.worldTimeSec - p.startedAtSec) % grow) / grow
}

export const plotProgress = (s: GameState, i: number): number => cycleProgress(s, { plot: i })
export const penProgress = (s: GameState, a: AnimalId): number => cycleProgress(s, { pen: a })
/** A plot with something to collect. */
export const isRipe = (s: GameState, i: number): boolean => pileOf(s, { plot: i }) > 0
/** A pen with something to collect. */
export const penReady = (s: GameState, a: AnimalId): boolean => pileOf(s, { pen: a }) > 0

/** Every plot and pen, as spots. */
export function allSpots(s: GameState): FarmSpot[] {
  return [...s.farm.plots.map((_, i) => ({ plot: i })), ...(Object.keys(s.farm.pens) as AnimalId[]).map((a) => ({ pen: a }))]
}

/** The ingredient a spot makes; null when empty. */
export function spotCrop(s: GameState, spot: FarmSpot): IngredientId | null {
  return producer(s, spot)?.crop ?? null
}

export function spotLevel(s: GameState, spot: FarmSpot): number {
  return producer(s, spot)?.level ?? 0
}

/** Whether a plot already grows this plant: each plant is bought once. */
/** The plant plot `i` grows here. */
export function plotPlant(s: GameState, i: number): PlantId | null {
  return plotsFor(s.locationIndex)[i] ?? null
}

/** Empty plots, one per plant of this location's menu. */
export function emptyPlots(locationIndex: number): GameState['farm']['plots'] {
  return plotsFor(locationIndex).map(() => ({ crop: null, level: 0, startedAtSec: 0 }))
}

export function hasPlant(s: GameState, crop: IngredientId): boolean {
  return s.farm.plots.some((p) => p.crop === crop)
}

/** Plots and pens with something to collect. */
export function ripeCount(s: GameState): number {
  return allSpots(s).filter((spot) => pileOf(s, spot) > 0).length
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

export function farmhandCost(s: GameState): Decimal {
  return s.farm.hasFarmhand ? D(Infinity) : D(FARMHAND_COST).mul(locationMultiplier(s))
}

/** Price of buying a plant or an animal here. */
export function buyCost(s: GameState, id: IngredientId): Decimal {
  return D(CROPS[id].cost).mul(locationMultiplier(s))
}

/** Price of the next level of a spot; Infinity when empty or at the top level. */
export function levelUpCost(s: GameState, spot: FarmSpot): Decimal {
  const p = producer(s, spot)
  if (!p || p.level >= MAX_FARM_LEVEL) return D(Infinity)
  return buyCost(s, p.crop).mul(LEVEL_COST_MULT[p.level - 1])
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

/**
 * Moves a spot's pile into the pantry (what does not fit is lost; harvestWaste warns first). The cycle
 * under way keeps its progress; a full pile starts afresh, so nothing grows unseen while it waits.
 */
export function collect(s: GameState, spot: FarmSpot): GameEvent[] {
  const p = producer(s, spot)
  if (!p) return []
  const raw = rawCycles(s, p)
  if (raw < 1) return []
  const cycles = Math.min(STORE_CYCLES, raw)
  const amount = addToPantry(s, p.crop, cycles * p.level)
  setStart(s, spot, raw >= STORE_CYCLES ? s.worldTimeSec : p.startedAtSec + cycles * CROPS[p.crop].growSec)
  if ('plot' in spot) s.farm.plantHarvests += 1
  return [{ type: 'harvested', from: spot, crop: p.crop, amount }]
}

export const harvest = (s: GameState, i: number): GameEvent[] => collect(s, { plot: i })
export const collectPen = (s: GameState, a: AnimalId): GameEvent[] => collect(s, { pen: a })

/** What a tap harvests: one plot, one pen, or everything that is ready. */
export type HarvestSpot = FarmSpot | 'all'

/**
 * What harvesting `spot` would throw away, when at least one pile there finds its shelf already full.
 * Null when every pile adds something, even if some of it spills over.
 */
export function harvestWaste(s: GameState, spot: HarvestSpot): Partial<Record<IngredientId, number>> | null {
  const piles: [IngredientId, number][] = []
  for (const x of spot === 'all' ? allSpots(s) : [spot]) {
    const crop = spotCrop(s, x)
    const n = pileOf(s, x)
    if (crop && n > 0) piles.push([crop, n])
  }
  const room: Partial<Record<IngredientId, number>> = {}
  const lost: Partial<Record<IngredientId, number>> = {}
  let full = false
  for (const [id, n] of piles) {
    const left = room[id] ?? Math.max(0, pantryCap(s) - s.pantry[id])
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

/** A spot with a pile the farmhand leaves alone because its ingredient's shelf is full. */
export function isSpotStuck(s: GameState, spot: FarmSpot): boolean {
  const crop = spotCrop(s, spot)
  return s.farm.hasFarmhand && !!crop && pileOf(s, spot) > 0 && isFull(s, crop)
}

export const isPlotStuck = (s: GameState, i: number): boolean => isSpotStuck(s, { plot: i })
export const isPenStuck = (s: GameState, a: AnimalId): boolean => isSpotStuck(s, { pen: a })

/** The ingredients holding the farmhand up (plots first, then pens), each once. */
export function stuckIngredients(s: GameState): IngredientId[] {
  const ids = new Set<IngredientId>()
  for (const spot of allSpots(s)) if (isSpotStuck(s, spot)) ids.add(spotCrop(s, spot)!)
  return [...ids]
}

/** Units waiting on every plot and pen of one ingredient. */
export function pileFor(s: GameState, id: IngredientId): number {
  return allSpots(s).reduce((sum, spot) => sum + (spotCrop(s, spot) === id ? pileOf(s, spot) : 0), 0)
}

/** The farmhand: collects every pile whose shelf has room. */
export function farmhandPass(s: GameState): GameEvent[] {
  if (!s.farm.hasFarmhand) return []
  const events: GameEvent[] = []
  for (const spot of allSpots(s)) {
    if (pileOf(s, spot) > 0 && !isSpotStuck(s, spot)) events.push(...collect(s, spot))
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
 * The farmhand's work over a closed-game gap: collects what was waiting, then every cycle that finishes
 * in the gap (it never lets a pile fill up).
 */
export function farmhandOffline(s: GameState, elapsedSec: number): void {
  if (!s.farm.hasFarmhand || elapsedSec <= 0) return
  for (const spot of allSpots(s)) collect(s, spot)
  const end = s.worldTimeSec + elapsedSec
  for (const spot of allSpots(s)) {
    const p = producer(s, spot)
    if (!p) continue
    const grow = CROPS[p.crop].growSec
    const cycles = Math.floor((end - p.startedAtSec) / grow)
    if (cycles < 1) continue
    addToPantry(s, p.crop, cycles * p.level)
    setStart(s, spot, p.startedAtSec + cycles * grow)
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
