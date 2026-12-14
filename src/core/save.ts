import { initialEventSeed, isBoostId, isTimedBoostId } from './boosts'
import { customerIdentity, isArchetypeId } from './customers'
import { FIRST_VISITOR_SEC, STATIONS, UPGRADE_IDS } from './data'
import { cleanShopName } from './shopName'
import { maxTier } from './economy'
import { D } from './decimal'
import type { GameState } from './types'

export const CURRENT_SAVE_VERSION = 1

const DECIMAL_FIELDS = ['cash', 'lifetimeEarned', 'runEarned'] as const

/** FNV-1a 32-bit, hex. Detects accidental corruption and casual edits, not a security boundary. */
export function checksum(str: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function serialize(s: GameState): string {
  const data = { ...s, cash: s.cash.toString(), lifetimeEarned: s.lifetimeEarned.toString(), runEarned: s.runEarned.toString() }
  const json = JSON.stringify(data)
  return `{"v":${CURRENT_SAVE_VERSION},"sum":"${checksum(json)}","data":${json}}`
}

function isValidShape(d: Record<string, unknown>): boolean {
  const num = (k: string) => typeof d[k] === 'number' && Number.isFinite(d[k])
  if (!['rngSeed', 'nextCustomerId', 'stars', 'locationIndex', 'spawnTimerSec', 'lastSavedAt'].every(num)) return false
  if (!DECIMAL_FIELDS.every((k) => typeof d[k] === 'string')) return false
  if (typeof d.hasWaiter !== 'boolean' || typeof d.hasManager !== 'boolean' || !Array.isArray(d.queue)) return false
  const st = d.stations as Record<string, { level?: unknown }> | undefined
  if (!st || !STATIONS.every(({ id }) => typeof st[id]?.level === 'number')) return false
  const up = d.upgrades as Record<string, unknown> | undefined
  // `shade` may be missing: such saves predate decor and are migrated after validation.
  return !!up && ['seats', 'promo', 'tips'].every((k) => typeof up[k] === 'number')
}

/** Old upgrade level → decor tier: the tier whose stat is closest to what that level gave. */
const LEGACY_TIER_FROM: Record<'seats' | 'promo' | 'tips', readonly number[]> = {
  // Minimum old level for tiers 1, 2, 3.
  seats: [1, 3, 6],
  promo: [1, 5, 12],
  tips: [1, 5, 12],
}

/** Saves from before decor stored levels (up to 7 / 20 / 20) and had no shade; map them onto tiers. */
function migrateDecor(up: Record<string, number>): boolean {
  if (up.shade === undefined) {
    for (const id of ['seats', 'promo', 'tips'] as const) up[id] = LEGACY_TIER_FROM[id].filter((min) => up[id] >= min).length
    up.shade = 0
  }
  return UPGRADE_IDS.every((id) => Number.isInteger(up[id]) && up[id] >= 0 && up[id] <= maxTier(id))
}

/** Saves from before customer archetypes have queued customers without one; give them one. */
function migrateQueue(queue: unknown[]): boolean {
  for (const c of queue) {
    if (!c || typeof c !== 'object') return false
    const q = c as Record<string, unknown>
    if (typeof q.id !== 'number' || !Number.isFinite(q.id)) return false
    const seedOk = Number.isInteger(q.appearanceSeed) && (q.appearanceSeed as number) >= 0 && (q.appearanceSeed as number) <= 0xffffffff
    if (!isArchetypeId(q.archetype) || !seedOk) Object.assign(q, customerIdentity(0, q.id))
    // Saves from before the walk-in have everyone already at the cart.
    if (typeof q.walkInSec !== 'number' || !Number.isFinite(q.walkInSec) || q.walkInSec < 0) q.walkInSec = 0
  }
  return true
}

const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0

/** Saves from before visitors lack their fields; fill defaults, then check them. A loaded visitor is never engaged. */
function migrateVisitors(d: Record<string, unknown>): boolean {
  if (d.visitor === undefined) d.visitor = null
  if (d.visitorTimerSec === undefined) d.visitorTimerSec = FIRST_VISITOR_SEC
  if (d.boosts === undefined) d.boosts = {}
  if (d.eventSeed === undefined) d.eventSeed = initialEventSeed(d.rngSeed as number)
  const v = d.visitor as Record<string, unknown> | null
  if (v !== null) {
    if (typeof v !== 'object' || !isBoostId(v.boost) || !isTime(v.remainingSec)) return false
    v.engaged = false
  }
  const b = d.boosts as Record<string, unknown>
  if (!b || typeof b !== 'object' || Array.isArray(b)) return false
  if (!Object.entries(b).every(([k, x]) => isTimedBoostId(k) && isTime(x))) return false
  const seed = d.eventSeed
  return isTime(d.visitorTimerSec) && Number.isInteger(seed) && (seed as number) <= 0xffffffff && (seed as number) >= 0
}

export function deserialize(raw: string): GameState | null {
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.v !== CURRENT_SAVE_VERSION || typeof parsed.data !== 'object' || !parsed.data) return null
    if (checksum(JSON.stringify(parsed.data)) !== parsed.sum) return null
    const d = parsed.data as Record<string, unknown>
    if (!isValidShape(d)) return null
    if (!migrateDecor(d.upgrades as Record<string, number>)) return null
    if (!migrateQueue(d.queue as unknown[])) return null
    if (!migrateVisitors(d)) return null
    // Saves from before day/night have no clock; start them at day 1.
    if (d.worldTimeSec === undefined) d.worldTimeSec = 0
    if (typeof d.worldTimeSec !== 'number' || !Number.isFinite(d.worldTimeSec) || d.worldTimeSec < 0) return null
    // Saves from before shop names have none; a bad one falls back to the default.
    d.shopName = typeof d.shopName === 'string' ? cleanShopName(d.shopName) : ''
    const decimals = Object.fromEntries(DECIMAL_FIELDS.map((k) => [k, D(d[k] as string)]))
    if (Object.values(decimals).some((x) => !Number.isFinite(x.mantissa) || !Number.isFinite(x.exponent))) return null
    return { ...(d as unknown as GameState), ...decimals }
  } catch {
    return null
  }
}
