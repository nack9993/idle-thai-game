import { AD_DAILY_CAP, MARKET_SHARE } from './data'
import type { Decimal } from './decimal'
import { steadyDishesPerSec, steadyIncomePerSec } from './economy'
import type { GameState, PerkId } from './types'

export const PERK_IDS: readonly PerkId[] = ['vip', 'doubleIncome', 'starter']

export function isPerkId(x: unknown): x is PerkId {
  return typeof x === 'string' && (PERK_IDS as readonly string[]).includes(x)
}

export function hasPerk(s: GameState, id: PerkId): boolean {
  return s.perks[id] === true
}

/** Owns a perk now. The starter pack's manager is hired at once. */
export function grantPerk(s: GameState, id: PerkId): void {
  s.perks[id] = true
  if (id === 'starter') s.hasManager = true
}

/** Makes the owned perks exactly `ids`, as the store reports them. A manager already hired stays. */
export function setPerks(s: GameState, ids: readonly PerkId[]): void {
  s.perks = {}
  for (const id of ids) grantPerk(s, id)
}

const MS_PER_DAY = 86_400_000

function dayOf(nowMs: number): number {
  return Math.floor(nowMs / MS_PER_DAY)
}

/** Rewarded ads still allowed today. */
export function adsLeft(s: GameState, nowMs: number): number {
  const used = s.adsToday.day === dayOf(nowMs) ? s.adsToday.count : 0
  return Math.max(0, AD_DAILY_CAP - used)
}

/** Counts one watched rewarded ad against today's cap. */
export function recordAd(s: GameState, nowMs: number): void {
  const day = dayOf(nowMs)
  s.adsToday = s.adsToday.day === day ? { day, count: s.adsToday.count + 1 } : { day, count: 1 }
}

/** Cash a time-warp of `hours` pays: steady income of every open station at market prices, like the cash boost. */
export function timeWarpCash(s: GameState, hours: number): Decimal {
  return steadyIncomePerSec(s, false).mul(hours * 3600).mul(1 - MARKET_SHARE)
}

/** Dishes the shop sells in a time-warp of `hours`: what `timeWarpCash` pays for. */
export function timeWarpDishes(s: GameState, hours: number): number {
  return Math.max(1, Math.round(steadyDishesPerSec(s, false) * hours * 3600))
}

/** Pays a time-warp at once; counted as earnings. Returns the amount. */
export function grantTimeWarp(s: GameState, hours: number): Decimal {
  const cash = timeWarpCash(s, hours)
  s.cash = s.cash.add(cash)
  s.lifetimeEarned = s.lifetimeEarned.add(cash)
  s.runEarned = s.runEarned.add(cash)
  return cash
}
