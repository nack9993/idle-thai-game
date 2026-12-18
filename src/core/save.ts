import { initialEventSeed, isBoostId, isTimedBoostId } from './boosts'
import { CHARACTER_IDS, CHARACTERS, characterOf, type CharacterId, customerIdentity, isArchetypeId, isCharacterId } from './customers'
import {
  ANIMAL_IDS,
  FARM_UPGRADES,
  FIRST_VISITOR_SEC,
  INGREDIENT_IDS,
  LOCATIONS,
  locationIngredients,
  MAX_FARM_LEVEL,
  PLANT_IDS,
  plotsFor,
  STATIONS,
  UPGRADE_IDS,
} from './data'
import { isPerkId } from './perks'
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
    // Saves from before the album have customers without a character; give them one of their archetype.
    if (!isCharacterId(q.character) || !CHARACTERS[q.character].archetypes.includes(q.archetype as never)) {
      q.character = characterOf(q.archetype as never, q.appearanceSeed as number)
    }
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

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** Saves from before the farm lack farm, pantry and the stations' market units; fill defaults, then check them. */
/** Ingredient ids renamed when the farm went per-location; `fruit` was dropped (stock lost, plots cleared). */
const RENAMED: Record<string, string> = { herb: 'basil', seafood: 'shrimp' }
const DROPPED = 'fruit'

/** Moves stock, pens and plots of renamed ingredients to their new ids, and drops removed ones. */
function renameLegacyIds(pantry: Record<string, unknown>, pens: Record<string, unknown>, plots: unknown[]): void {
  for (const [old, now] of Object.entries(RENAMED)) {
    if (old in pantry) {
      const n = pantry[old]
      pantry[now] = typeof n === 'number' && typeof pantry[now] === 'number' ? (pantry[now] as number) + n : (pantry[now] ?? n)
      delete pantry[old]
    }
    if (old in pens) {
      const empty = !isRecord(pens[now]) || pens[now].startedAtSec === null
      if (pens[now] === undefined || empty) pens[now] = pens[old]
      delete pens[old]
    }
  }
  delete pantry[DROPPED]
  for (const p of plots) {
    if (!isRecord(p)) continue
    if (p.crop === DROPPED) {
      p.crop = null
      p.plantedAtSec = 0
    } else if (typeof p.crop === 'string' && p.crop in RENAMED) p.crop = RENAMED[p.crop]
  }
}

/**
 * Saves from before plants were bought once: a sown plot keeps its plant and a running pen its animal,
 * at level 1, if a dish here uses them (else they are cleared). Fertilizer is gone.
 */
function toBoughtFarm(d: Record<string, unknown>, f: Record<string, unknown>): void {
  delete f.fertilizer
  const here = new Set<unknown>(Number.isInteger(d.locationIndex) && LOCATIONS[d.locationIndex as number] ? locationIngredients(d.locationIndex as number) : [])
  for (const p of f.plots as unknown[]) {
    if (!isRecord(p) || 'level' in p) continue
    const keep = p.crop !== null && here.has(p.crop)
    p.startedAtSec = keep ? p.plantedAtSec : 0
    p.level = keep ? 1 : 0
    if (!keep) p.crop = null
    delete p.plantedAtSec
  }
  for (const [id, pen] of Object.entries(f.pens as Record<string, unknown>)) {
    if (!isRecord(pen) || 'level' in pen) continue
    const keep = pen.startedAtSec !== null && here.has(id)
    pen.level = keep ? 1 : 0
    pen.startedAtSec = keep ? pen.startedAtSec : 0
  }
}

/**
 * One plot per plant of the location's menu, in plotsFor order. Saves from when plots were bought kept
 * plants in any plot; each plant goes to its own plot (a second one of a kind is dropped).
 */
function fitPlotsToMenu(d: Record<string, unknown>, f: Record<string, unknown>): boolean {
  if (!Number.isInteger(d.locationIndex) || !LOCATIONS[d.locationIndex as number]) return false
  const old = f.plots as Record<string, unknown>[]
  f.plots = plotsFor(d.locationIndex as number).map((id) => old.find((p) => p.crop === id) ?? { crop: null, level: 0, startedAtSec: 0 })
  return true
}

function migrateFarm(d: Record<string, unknown>): boolean {
  if (d.farm === undefined) {
    d.farm = {
      plots: [],
      pens: Object.fromEntries(ANIMAL_IDS.map((id) => [id, { startedAtSec: null }])),
      barn: 0,
      hasFarmhand: false,
    }
  }
  if (d.pantry === undefined) d.pantry = Object.fromEntries(INGREDIENT_IDS.map((id) => [id, 0]))
  for (const { id } of STATIONS) {
    const st = (d.stations as Record<string, Record<string, unknown>>)[id]
    if (st.readyMarketUnits === undefined) st.readyMarketUnits = 0
    const cooking = st.cooking
    if (isRecord(cooking) && cooking.marketUnits === undefined) cooking.marketUnits = 0
    if (!isTime(st.readyMarketUnits)) return false
    if (isRecord(cooking) && !isTime(cooking.marketUnits)) return false
  }
  const f = d.farm
  if (!isRecord(f) || !Array.isArray(f.plots) || !isRecord(f.pens) || !isRecord(d.pantry)) return false
  renameLegacyIds(d.pantry, f.pens, f.plots)
  // Ingredients and animals added after the save was made start empty.
  for (const id of INGREDIENT_IDS) if (d.pantry[id] === undefined) d.pantry[id] = 0
  for (const id of ANIMAL_IDS) if (f.pens[id] === undefined) f.pens[id] = { level: 0, startedAtSec: 0 }
  // Saves from before the count: back then, a new game stocked no plants, so any in the pantry were harvested.
  if (f.plantHarvests === undefined) f.plantHarvests = PLANT_IDS.some((id) => (d.pantry as Record<string, number>)[id] > 0) ? 1 : 0
  if (!Number.isInteger(f.plantHarvests) || !isTime(f.plantHarvests)) return false
  toBoughtFarm(d, f)
  const levelOk = (x: unknown, owned: boolean) =>
    Number.isInteger(x) && (owned ? (x as number) >= 1 && (x as number) <= MAX_FARM_LEVEL : x === 0)
  const plotOk = (p: unknown) =>
    isRecord(p) && (p.crop === null || (PLANT_IDS as readonly unknown[]).includes(p.crop)) && levelOk(p.level, p.crop !== null) && isTime(p.startedAtSec)
  if (!f.plots.every(plotOk) || !fitPlotsToMenu(d, f)) return false
  const pens = f.pens
  const penOk = (p: unknown) => isRecord(p) && Number.isInteger(p.level) && (p.level as number) >= 0 && (p.level as number) <= MAX_FARM_LEVEL && isTime(p.startedAtSec)
  if (!ANIMAL_IDS.every((id) => penOk(pens[id]))) return false
  const tierOk = (x: unknown, id: keyof typeof FARM_UPGRADES) =>
    Number.isInteger(x) && (x as number) >= 0 && (x as number) <= FARM_UPGRADES[id].tiers.length
  if (!tierOk(f.barn, 'barn') || typeof f.hasFarmhand !== 'boolean') return false
  const pantry = d.pantry
  return INGREDIENT_IDS.every((id) => isTime(pantry[id]))
}

/** Saves from before the store own no perks and have watched no ads; an unknown perk means a bad save. */
function migratePerks(d: Record<string, unknown>): boolean {
  if (d.perks === undefined) d.perks = {}
  if (d.adsToday === undefined) d.adsToday = { day: 0, count: 0 }
  const p = d.perks
  if (!isRecord(p) || !Object.entries(p).every(([k, v]) => isPerkId(k) && v === true)) return false
  const a = d.adsToday
  return isRecord(a) && Number.isInteger(a.day) && Number.isInteger(a.count) && isTime(a.day) && isTime(a.count)
}

/** Saves from before the mailbox have read and claimed nothing. */
function migrateMail(d: Record<string, unknown>): boolean {
  if (d.mail === undefined) d.mail = { read: [], claimed: [] }
  const ids = (x: unknown) => Array.isArray(x) && x.every((id) => typeof id === 'string')
  return isRecord(d.mail) && ids(d.mail.read) && ids(d.mail.claimed)
}

/**
 * Saves from before the album get every character their progress would have met: all from earlier
 * locations, and those of the dishes open here. They have seen them all already, so none is new.
 */
function migrateAlbum(d: Record<string, unknown>): boolean {
  if (d.album === undefined) {
    const loc = d.locationIndex as number
    const stations = d.stations as Record<string, { level: number }>
    const met = CHARACTER_IDS.filter((id) => {
      const { location, station } = CHARACTERS[id].unlock
      return location < loc || (location === loc && stations[station].level > 0)
    })
    d.album = { met, unseen: [], served: Object.fromEntries(met.map((id) => [id, 1])) }
  }
  const a = d.album
  if (!isRecord(a) || !Array.isArray(a.met) || !Array.isArray(a.unseen) || !isRecord(a.served)) return false
  const ids = (xs: unknown[]): xs is CharacterId[] => xs.every(isCharacterId) && new Set(xs).size === xs.length
  if (!ids(a.met) || !ids(a.unseen)) return false
  return Object.entries(a.served).every(([k, n]) => isCharacterId(k) && Number.isInteger(n) && isTime(n))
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
    if (!migrateFarm(d)) return null
    if (!migratePerks(d)) return null
    if (!migrateMail(d)) return null
    if (!migrateAlbum(d)) return null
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
