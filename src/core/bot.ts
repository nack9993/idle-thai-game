import { claimVisitor } from './boosts'
import { buyStationLevel, buyUpgrade, hireChef, hireWaiter, prestige, tapStation } from './actions'
import { STATION_BY_ID, STATIONS, STEP_SEC, UPGRADE_IDS, WAITER_COST } from './data'
import { D, type Decimal } from './decimal'
import { globalMultiplier, levelCost, maxTier, profitPerDish, spawnIntervalSec, tierValue, upgradeCost } from './economy'
import { canPrestige, nextLeaseCost } from './offline'
import { createInitialState } from './state'
import { tick } from './tick'
import type { GameState, StationId, UpgradeId } from './types'

export interface BotReport {
  unlockTimesSec: Partial<Record<StationId, number>>
  firstPrestigeReadySec: number | null
  /** With `autoMove`: seconds spent at each location before moving on (index = location left). */
  runSecByLocation: number[]
  samples: { t: number; cash: string; runEarned: string }[]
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

function options(s: GameState, incomePerSec: number): Option[] {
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
  return opts
}

/** Spends cash on the best-payback purchase; waits (saves up) when it is not yet affordable. */
function shop(s: GameState, incomePerSec: number): void {
  const income = Math.max(incomePerSec, 0.1)
  const lease = nextLeaseCost(s)
  if (lease !== null && (lease - s.cash.toNumber()) / income <= SAVE_FOR_LEASE_SEC) return
  // Time until the purchase pays off, counting the time spent saving up for it.
  const score = (o: Option) => Math.max(0, o.cost.sub(s.cash).toNumber()) / income + o.cost.toNumber() / o.gain
  for (let guard = 0; guard < 100; guard++) {
    const best = options(s, incomePerSec).reduce((a, b) => (score(b) < score(a) ? b : a))
    if (!s.cash.gte(best.cost) || !best.buy(s)) return
  }
}

/** A tap goes where it does something: serve a ready dish, else start a waiting order. */
function smartTap(s: GameState): void {
  for (const { id } of STATIONS) {
    if (tapStation(s, id).length > 0) return
  }
}

/** `claimBoosts`: take every visitor's boost the moment they arrive (off by default, so balance numbers stay boost-free). */
export function runBot(opts: { seconds: number; tapsPerSec: number; seed?: number; autoMove?: boolean; claimBoosts?: boolean }): BotReport {
  const s = createInitialState(0, opts.seed ?? 1)
  const report: BotReport = { unlockTimesSec: { 'moo-ping': 0 }, firstPrestigeReadySec: null, runSecByLocation: [], samples: [] }
  const steps = Math.round(opts.seconds / STEP_SEC)
  const tapEvery = opts.tapsPerSec > 0 ? Math.max(1, Math.round(1 / (opts.tapsPerSec * STEP_SEC))) : Infinity
  const window: number[] = []
  let windowSum = 0
  let runStart = 0

  for (let i = 1; i <= steps; i++) {
    const t = i * STEP_SEC
    const before = s.runEarned.toNumber()
    tick(s, STEP_SEC)
    if (opts.claimBoosts && s.visitor) claimVisitor(s)
    if (i % tapEvery === 0) smartTap(s)
    const earned = s.runEarned.toNumber() - before
    window.push(earned)
    windowSum += earned
    if (window.length > INCOME_WINDOW_SEC / STEP_SEC) windowSum -= window.shift()!

    shop(s, windowSum / (window.length * STEP_SEC))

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
  return report
}

