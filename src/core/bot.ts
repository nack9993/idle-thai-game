import { claimVisitor } from './boosts'
import {
  buyFarmUpgrade, buyPlot, buyStationLevel, buyUpgrade, harvestAll, hireChef, hireFarmhand, hireWaiter, plant, prestige, startPen,
  tapStation,
} from './actions'
import { CROPS, INGREDIENT_IDS, MARKET_SHARE, pensFor, PLANT_IDS, STATION_BY_ID, STATIONS, STEP_SEC, UPGRADE_IDS, WAITER_COST } from './data'
import { D, type Decimal } from './decimal'
import { globalMultiplier, levelCost, maxTier, profitPerDish, spawnIntervalSec, tierValue, upgradeCost } from './economy'
import { cropYield, farmUpgradeCost, farmhandCost, pantryCap, plotCost, recipeFor } from './farm'
import { canPrestige, nextLeaseCost } from './offline'
import { createInitialState } from './state'
import { tick } from './tick'
import type { FarmState, GameEvent, GameState, IngredientId, PlantId, StationId, UpgradeId } from './types'

export interface BotReport {
  unlockTimesSec: Partial<Record<StationId, number>>
  firstPrestigeReadySec: number | null
  /** With `autoMove`: seconds spent at each location before moving on (index = location left). */
  runSecByLocation: number[]
  samples: { t: number; cash: string; runEarned: string }[]
  /** Share of the market cost the pantry saved, weighted by payout (0 = all market, 1 = all farm). */
  farmCoverage: number
}

interface Option {
  cost: Decimal
  /** Estimated extra income per second. */
  gain: number
  buy: (s: GameState) => boolean
}

const INCOME_WINDOW_SEC = 30
/** Once the next lease is this close in saving time, stop buying and save for the move. */
const SAVE_FOR_LEASE_SEC = 600
/** The bot judges ingredient demand from the dishes served over this window. */
const DEMAND_WINDOW_SEC = 60

type Units = Record<IngredientId, number>

/** How the bot farms: its hand cadence and the dishes each station served per minute lately. */
interface Farming {
  everySec: number
  servedPerMin: Record<StationId, number>
}

/** Ingredient units per minute the menu uses at the current serving rate. */
function demandPerMin(s: GameState, servedPerMin: Record<StationId, number>): Units {
  const demand = Object.fromEntries(INGREDIENT_IDS.map((id) => [id, 0])) as Units
  for (const { id: station } of STATIONS) {
    if (s.stations[station].level === 0) continue
    for (const [id, n] of Object.entries(recipeFor(s, station)) as [IngredientId, number][]) demand[id] += servedPerMin[station] * n
  }
  return demand
}

/** The plant whose demand most exceeds supply (null when the menu needs no plants). */
function mostLacking(demand: Units, supply: Units): PlantId | null {
  const wanted = PLANT_IDS.filter((p) => demand[p] > 0)
  if (wanted.length === 0) return null
  return wanted.reduce((a, b) => (demand[b] - supply[b] > demand[a] - supply[a] ? b : a))
}

/**
 * Estimated covered share of demanded units with this farm, harvested every `farmEverySec`
 * (or as soon as ripe with a farmhand). Planted plots keep their crop; empty ones go to the biggest shortfall.
 */
function farmCoverageEstimate(s: GameState, demand: Units, farm: FarmState, farmEverySec: number): number {
  const sim = { ...s, farm }
  const ratePerMin = (id: IngredientId) => {
    const grow = CROPS[id].growSec
    const cycle = farm.hasFarmhand ? grow : Math.ceil(grow / farmEverySec) * farmEverySec
    return (60 * Math.min(cropYield(sim, id), pantryCap(sim))) / cycle
  }
  const total = INGREDIENT_IDS.reduce((sum, id) => sum + demand[id], 0)
  if (total === 0) return 1
  const supply = Object.fromEntries(INGREDIENT_IDS.map((id) => [id, 0])) as Units
  for (const a of pensFor(s.locationIndex)) supply[a] += ratePerMin(a)
  for (const plot of farm.plots) {
    const crop = plot.crop ?? mostLacking(demand, supply)
    if (crop) supply[crop] += ratePerMin(crop)
  }
  return INGREDIENT_IDS.reduce((sum, id) => sum + Math.min(supply[id], demand[id]), 0) / total
}

/** Plot, fertilizer, barn and farmhand purchases, valued by the market cost they save. */
function farmOptions(s: GameState, income: number, farming: Farming): Option[] {
  const demand = demandPerMin(s, farming.servedPerMin)
  const now = farmCoverageEstimate(s, demand, s.farm, farming.everySec)
  const gainWith = (farm: Partial<FarmState>) =>
    Math.max(income * MARKET_SHARE * (farmCoverageEstimate(s, demand, { ...s.farm, ...farm }, farming.everySec) - now), 1e-9)
  const empty = { crop: null, plantedAtSec: 0 }
  const opts: Option[] = [
    { cost: plotCost(s), gain: gainWith({ plots: [...s.farm.plots, empty] }), buy: buyPlot },
    { cost: farmUpgradeCost(s, 'fertilizer'), gain: gainWith({ fertilizer: s.farm.fertilizer + 1 }), buy: (x) => buyFarmUpgrade(x, 'fertilizer') },
    { cost: farmUpgradeCost(s, 'barn'), gain: gainWith({ barn: s.farm.barn + 1 }), buy: (x) => buyFarmUpgrade(x, 'barn') },
    { cost: farmhandCost(s), gain: gainWith({ hasFarmhand: true }), buy: hireFarmhand },
  ]
  return opts.filter((o) => Number.isFinite(o.cost.toNumber()))
}

/** A hand farming pass: collect everything ripe, restart empty pens, sow empty plots with what the menu lacks most. */
function tendFarm(s: GameState, farming: Farming): void {
  harvestAll(s)
  for (const a of pensFor(s.locationIndex)) startPen(s, a)
  const demand = demandPerMin(s, farming.servedPerMin)
  const supply = Object.fromEntries(PLANT_IDS.map((p) => [p, s.pantry[p]])) as Units
  for (const plot of s.farm.plots) if (plot.crop) supply[plot.crop] += cropYield(s, plot.crop)
  s.farm.plots.forEach((plot, i) => {
    const best = plot.crop ? null : mostLacking(demand, supply)
    if (!best) return
    plant(s, i, best)
    supply[best] += cropYield(s, best)
  })
}

function options(s: GameState, incomePerSec: number, farming: Farming | null): Option[] {
  const opts: Option[] = []
  const income = Math.max(incomePerSec, 0.1)
  const mult = globalMultiplier(s).toNumber()
  // Income is demand-limited: each unlocked dish gets its own customer stream.
  const unlocked = STATIONS.filter(({ id }) => s.stations[id].level > 0)
  const perDishArrivals = 1 / (spawnIntervalSec(s) * unlocked.length)
  const profitAt = (id: StationId, lvl: number) => (lvl === 0 ? 0 : profitPerDish(STATION_BY_ID[id], lvl).toNumber())
  for (const def of STATIONS) {
    const st = s.stations[def.id]
    const gain = perDishArrivals * mult * (profitAt(def.id, st.level + 1) - profitAt(def.id, st.level))
    opts.push({ cost: levelCost(def, st.level), gain: Math.max(gain, 1e-9), buy: (x) => buyStationLevel(x, def.id) })
    if (st.level > 0 && !st.hasChef) {
      // A chef frees taps; worth roughly this station's share of income.
      opts.push({ cost: D(def.chefCost), gain: income / unlocked.length, buy: (x) => hireChef(x, def.id) })
    }
  }
  if (!s.hasWaiter) opts.push({ cost: D(WAITER_COST), gain: income * 0.5, buy: hireWaiter })
  // Fractional income gain of each decor item's next tier.
  const step = (id: UpgradeId) => tierValue(id, s.upgrades[id] + 1) - tierValue(id, s.upgrades[id])
  const upgradeGain: Record<UpgradeId, number> = {
    seats: 0.1 * step('seats'),
    promo: step('promo') / tierValue('promo', s.upgrades.promo),
    tips: step('tips') / tierValue('tips', s.upgrades.tips),
    // Fewer walk-outs; small, since an active player rarely lets the queue time out.
    shade: 0.002 * step('shade'),
  }
  for (const id of UPGRADE_IDS) {
    if (s.upgrades[id] >= maxTier(id)) continue
    opts.push({ cost: upgradeCost(id, s.upgrades[id]), gain: income * upgradeGain[id], buy: (x) => buyUpgrade(x, id) })
  }
  if (farming) opts.push(...farmOptions(s, income, farming))
  return opts
}

/** Spends cash on the best-payback purchase; waits (saves up) when it is not yet affordable. */
function shop(s: GameState, incomePerSec: number, farming: Farming | null): void {
  const income = Math.max(incomePerSec, 0.1)
  const lease = nextLeaseCost(s)
  if (lease !== null && (lease - s.cash.toNumber()) / income <= SAVE_FOR_LEASE_SEC) return
  // Time until the purchase pays off, counting the time spent saving up for it.
  const score = (o: Option) => Math.max(0, o.cost.sub(s.cash).toNumber()) / income + o.cost.toNumber() / o.gain
  for (let guard = 0; guard < 100; guard++) {
    const best = options(s, incomePerSec, farming).reduce((a, b) => (score(b) < score(a) ? b : a))
    if (!s.cash.gte(best.cost) || !best.buy(s)) return
  }
}

/** A tap goes where it does something: serve a ready dish, else start a waiting order. */
function smartTap(s: GameState): GameEvent[] {
  for (const { id } of STATIONS) {
    const events = tapStation(s, id)
    if (events.length > 0) return events
  }
  return []
}

/**
 * `claimBoosts`: take every visitor's boost the moment they arrive (off by default, so balance numbers stay boost-free).
 * `farmEverySec`: tend the farm by hand this often and buy farm upgrades; 0 (default) never farms.
 */
export function runBot(opts: {
  seconds: number; tapsPerSec: number; seed?: number; autoMove?: boolean; claimBoosts?: boolean; farmEverySec?: number
}): BotReport {
  const s = createInitialState(0, opts.seed ?? 1)
  const report: BotReport = {
    unlockTimesSec: { 'moo-ping': 0 }, firstPrestigeReadySec: null, runSecByLocation: [], samples: [], farmCoverage: 0,
  }
  const steps = Math.round(opts.seconds / STEP_SEC)
  const tapEvery = opts.tapsPerSec > 0 ? Math.max(1, Math.round(1 / (opts.tapsPerSec * STEP_SEC))) : Infinity
  const farmEverySec = opts.farmEverySec ?? 0
  const farmEvery = farmEverySec > 0 ? Math.max(1, Math.round(farmEverySec / STEP_SEC)) : Infinity
  const servedPerMin = Object.fromEntries(STATIONS.map(({ id }) => [id, 0])) as Record<StationId, number>
  const farming: Farming | null = farmEverySec > 0 ? { everySec: farmEverySec, servedPerMin } : null
  /** Serves inside the demand window, oldest first. */
  const recentServes: { t: number; id: StationId }[] = []
  let gross = 0
  let marketCost = 0
  const window: number[] = []
  let windowSum = 0
  let runStart = 0

  for (let i = 1; i <= steps; i++) {
    const t = i * STEP_SEC
    const before = s.runEarned.toNumber()
    const events = tick(s, STEP_SEC)
    if (opts.claimBoosts && s.visitor) claimVisitor(s)
    if (i % tapEvery === 0) events.push(...smartTap(s))
    for (const e of events) {
      if (e.type !== 'served') continue
      gross += e.amount.add(e.marketCost).toNumber()
      marketCost += e.marketCost.toNumber()
      recentServes.push({ t, id: e.stationId })
      servedPerMin[e.stationId] += 60 / DEMAND_WINDOW_SEC
    }
    while (recentServes.length > 0 && recentServes[0].t <= t - DEMAND_WINDOW_SEC) {
      servedPerMin[recentServes.shift()!.id] -= 60 / DEMAND_WINDOW_SEC
    }
    if (farming && (i === 1 || i % farmEvery === 0)) tendFarm(s, farming)
    const earned = s.runEarned.toNumber() - before
    window.push(earned)
    windowSum += earned
    if (window.length > INCOME_WINDOW_SEC / STEP_SEC) windowSum -= window.shift()!

    shop(s, windowSum / (window.length * STEP_SEC), farming)

    for (const { id } of STATIONS) {
      if (report.unlockTimesSec[id] === undefined && s.stations[id].level > 0) report.unlockTimesSec[id] = Math.round(t)
    }
    if (report.firstPrestigeReadySec === null && canPrestige(s)) report.firstPrestigeReadySec = Math.round(t)
    if (opts.autoMove && canPrestige(s)) {
      report.runSecByLocation.push(Math.round(t - runStart))
      runStart = t
      prestige(s, 0)
      window.length = 0
      windowSum = 0
    }
    if (i % Math.round(60 / STEP_SEC) === 0) {
      report.samples.push({ t: Math.round(t), cash: s.cash.toString(), runEarned: s.runEarned.toString() })
    }
  }
  report.farmCoverage = gross > 0 ? 1 - marketCost / (MARKET_SHARE * gross) : 0
  return report
}

