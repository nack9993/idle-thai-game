import { unlocksFor } from './customers'
import { CROPS, MANAGER_COST, STATION_BY_ID, UNLOCK_DISHES, WAITER_COST } from './data'
import { D, type Decimal } from './decimal'
import { levelCost, maxTier, upgradeCost } from './economy'
import {
  addToPantry, allSpots, buyCost, canGrow, hasPlant, collect, collectPen, type FarmSpot, farmUpgradeCost, farmhandCost, harvest, levelUpCost, plotCost, recipeFor, sellPrice,
} from './farm'

export { collect, collectPen, harvest }
import { canPrestige, prestigeStarsFor } from './offline'
import { cleanShopName } from './shopName'
import { createInitialState, starterPantry } from './state'
import { serve, startCooking } from './tick'
import type { AnimalId, FarmUpgradeId, GameEvent, GameState, IngredientId, PlantId, StationId, UpgradeId } from './types'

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
  if (st.level === 1) {
    meetCustomers(s, id)
    stockNewDish(s, id)
  }
  return true
}

/** A newly opened dish comes with UNLOCK_DISHES of its ingredients (up to the shelf cap). */
function stockNewDish(s: GameState, id: StationId): void {
  for (const [ing, n] of Object.entries(recipeFor(s, id)) as [IngredientId, number][]) addToPantry(s, ing, n * UNLOCK_DISHES)
}

/** Adds the characters this dish brings at this location to the album, the first time only. */
function meetCustomers(s: GameState, id: StationId): void {
  for (const c of unlocksFor(s.locationIndex, id)) {
    if (s.album.met.includes(c)) continue
    s.album.met.push(c)
    s.album.unseen.push(c)
  }
}

/** The player opened the album: nobody in it is new any more. */
export function markAlbumSeen(s: GameState): void {
  s.album.unseen = []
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

/** Buys a plant for an empty plot: only plants, never animals, one of each, and only what an open dish here uses. */
export function buyPlant(s: GameState, i: number, crop: PlantId): boolean {
  const plot = s.farm.plots[i]
  if (!plot || plot.crop !== null || !(crop in CROPS) || crop in s.farm.pens || !canGrow(s, crop) || hasPlant(s, crop)) return false
  if (!pay(s, buyCost(s, crop))) return false
  plot.crop = crop
  plot.level = 1
  plot.startedAtSec = s.worldTimeSec
  return true
}

/** Buys the animal of an empty pen, when an open dish here uses it. */
export function buyAnimal(s: GameState, a: AnimalId): boolean {
  const pen = s.farm.pens[a]
  if (!pen || pen.level > 0 || !canGrow(s, a)) return false
  if (!pay(s, buyCost(s, a))) return false
  pen.level = 1
  pen.startedAtSec = s.worldTimeSec
  return true
}

/** One more unit per cycle for a plant or animal. What already piled up counts at the new level. */
export function levelUpSpot(s: GameState, spot: FarmSpot): boolean {
  if (!pay(s, levelUpCost(s, spot))) return false
  if ('plot' in spot) s.farm.plots[spot.plot].level += 1
  else s.farm.pens[spot.pen].level += 1
  return true
}

/** Collects every plot and pen with a pile. */
export function harvestAll(s: GameState): GameEvent[] {
  return allSpots(s).flatMap((spot) => collect(s, spot))
}

export function buyPlot(s: GameState): boolean {
  if (!pay(s, plotCost(s))) return false
  s.farm.plots.push({ crop: null, level: 0, startedAtSec: 0 })
  return true
}

export function buyFarmUpgrade(s: GameState, id: FarmUpgradeId): boolean {
  if (!pay(s, farmUpgradeCost(s, id))) return false
  s.farm[id] += 1
  return true
}

export function hireFarmhand(s: GameState): boolean {
  if (!pay(s, farmhandCost(s))) return false
  s.farm.hasFarmhand = true
  return true
}

/**
 * Sells up to `n` units of an ingredient from the pantry. The cash is not counted as earnings, so
 * selling never adds prestige stars. Returns the cash paid, or null when there was nothing to sell.
 */
export function sellIngredient(s: GameState, id: IngredientId, n: number): Decimal | null {
  const sold = Math.min(Math.floor(n), s.pantry[id])
  if (sold <= 0) return null
  const paid = sellPrice(s, id, sold)
  s.pantry[id] -= sold
  s.cash = s.cash.add(paid)
  return paid
}

/** Player tap: serve a ready dish, otherwise start cooking for a waiting customer. */
export function tapStation(s: GameState, id: StationId): GameEvent[] {
  if (s.stations[id].readyFor !== null) return serve(s, id)
  return startCooking(s, id)
}

/** Player tap on a customer's order: serve their dish if it is ready, otherwise start cooking it for them. */
export function tapCustomer(s: GameState, customerId: number): GameEvent[] {
  const customer = s.queue.find((c) => c.id === customerId)
  if (!customer) return []
  if (s.stations[customer.stationId].readyFor === customerId) return serve(s, customer.stationId)
  return startCooking(s, customer.stationId, customerId)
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
    // Plants and animals stay behind; bought plots, the barn and the farmhand move along.
    farm: {
      ...s.farm,
      plots: s.farm.plots.map(() => ({ crop: null, level: 0, startedAtSec: 0 })),
      pens: Object.fromEntries(Object.keys(s.farm.pens).map((a) => [a, { level: 0, startedAtSec: 0 }])) as GameState['farm']['pens'],
    },
    perks: s.perks,
    mail: s.mail,
    album: s.album,
    adsToday: s.adsToday,
    hasManager: !!s.perks.starter,
  }
  Object.assign(s, createInitialState(nowMs, s.rngSeed), keep)
  s.pantry = starterPantry(s.locationIndex)
  return true
}

/** The offline reward paid once more (after a rewarded ad, or free with VIP); counted as earnings like offline income. */
export function claimOfflineBonus(s: GameState, amount: Decimal): void {
  if (!amount.gt(0)) return
  s.cash = s.cash.add(amount)
  s.lifetimeEarned = s.lifetimeEarned.add(amount)
  s.runEarned = s.runEarned.add(amount)
}
