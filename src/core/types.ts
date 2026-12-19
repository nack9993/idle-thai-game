import type { ArchetypeId, CharacterId } from './customers'
import type { Decimal } from './decimal'

export type StationId = 'moo-ping' | 'som-tam' | 'pad-thai' | 'kuay-tiew' | 'cha-thai'
/** Shop decor. Ids kept from the pre-decor upgrades so saves and code stay stable. */
export type UpgradeId = 'seats' | 'promo' | 'tips' | 'shade'

export type DishId =
  | StationId
  | 'luk-chin-ping' | 'kai-tod' | 'hoi-tod' | 'roti' | 'taengmo-pun'
  | 'khao-man-kai' | 'khao-kha-moo' | 'kaprao' | 'tom-yum-kung' | 'oliang'
  | 'khanom-jeeb' | 'ped-yang' | 'kuay-jap' | 'khao-moo-daeng' | 'bua-loy'
  | 'khao-soi' | 'massaman' | 'poo-pad-pong-karee' | 'khao-niao-mamuang' | 'cha-thai-pun'

/** What a station slot sells at one location: name and sprite only, never balance. */
export interface DishDef {
  id: DishId
  nameTh: string
  nameEn: string
}

/** A station slot: balance numbers shared by every location; the dish it sells comes from MENUS. */
export interface StationDef {
  id: StationId
  unlockCost: number
  baseProfit: number
  baseCookSec: number
  baseLevelCost: number
  levelCostGrowth: number
  chefCost: number
}

export interface LocationDef {
  id: string
  nameTh: string
  nameEn: string
  profitMultiplier: number
  /** Lease (ค่าเซ้ง): cash paid to move the shop here. 0 for the starting location. */
  leaseCost: number
}

/** One decor tier: its price and the stat it gives once bought. */
export interface DecorTier {
  cost: number
  /** seats: extra seats; promo: spawn-rate multiplier; tips: profit multiplier; shade: extra patience seconds. */
  value: number
}

/** A decor item bought in tiers 1..tiers.length; each tier swaps its art in the scene. */
export interface UpgradeDef {
  id: UpgradeId
  tiers: readonly DecorTier[]
}

/** What a visitor offers. `cash` pays at once; the others run for BOOST_SEC. */
export type BoostId = 'income' | 'rush' | 'speed' | 'cash'
export type TimedBoostId = Exclude<BoostId, 'cash'>

/** A special visitor by the cart, offering one boost. */
export interface Visitor {
  boost: BoostId
  /** Seconds before they walk off; frozen while engaged. */
  remainingSec: number
  /** True while the player is looking at their offer (later: watching an ad). */
  engaged: boolean
}

export interface Customer {
  id: number
  stationId: StationId
  /** Which drawn character they are; only met ones come. */
  character: CharacterId
  /** Who they are; picks their look and idle behaviour. No effect on the economy. */
  archetype: ArchetypeId
  /** Picks the look within the archetype; stable for the visit. */
  appearanceSeed: number
  /** Seconds spent waiting with no dish on the way; at patienceSec() they leave. */
  waitedSec: number
  /** Seconds left walking up to the cart; their order can't be started until it reaches 0. */
  walkInSec: number
}

export type AnimalId = 'pork' | 'poultry' | 'shrimp' | 'oyster' | 'duck' | 'crab'
export type PlantId =
  | 'rice' | 'flour' | 'basil' | 'chili' | 'garlic' | 'shallot' | 'lime' | 'lemongrass'
  | 'cucumber' | 'papaya' | 'watermelon' | 'banana' | 'mango' | 'coconut' | 'tea' | 'coffee'
export type IngredientId = AnimalId | PlantId
/** Ingredient units a dish needs. */
export type Recipe = Partial<Record<IngredientId, number>>

export interface CropDef {
  id: IngredientId
  nameTh: string
  nameEn: string
  /** Seconds per unit at level 1. */
  growSec: number
  /** Price of the plant (animal) at the first location; upgrades scale from it. */
  cost: number
}

/**
 * A bought plant stays and makes `level` units every growSec; units pile up (see STORE_CYCLES) until
 * collected. `level` is 0 and `crop` null while the plot is empty.
 */
export interface Plot { crop: PlantId | null; level: number; startedAtSec: number }
/** Same as a plot; level 0 = no animal bought yet. */
export interface Pen { level: number; startedAtSec: number }
export type FarmUpgradeId = 'barn'

export interface FarmState {
  plots: Plot[]
  pens: Record<AnimalId, Pen>
  barn: number
  hasFarmhand: boolean
  /** Plots harvested ever (pens not counted); the tutorial reads it, since opened dishes also stock plants. */
  plantHarvests: number
}

export interface StationState {
  /** 0 = locked */
  level: number
  hasChef: boolean
  cooking: { customerId: number; remainingSec: number; marketUnits: number } | null
  readyFor: number | null
  /** Recipe units bought at market for the ready dish (0 when none is ready). */
  readyMarketUnits: number
}

/** Things bought in the store; they outlive every move. */
export type PerkId = 'vip' | 'doubleIncome' | 'starter'

export interface GameState {
  version: 1
  rngSeed: number
  nextCustomerId: number
  cash: Decimal
  lifetimeEarned: Decimal
  runEarned: Decimal
  stars: number
  locationIndex: number
  stations: Record<StationId, StationState>
  /** Decor tier per item, 0 = not bought. */
  upgrades: Record<UpgradeId, number>
  hasWaiter: boolean
  hasManager: boolean
  queue: Customer[]
  spawnTimerSec: number
  /** In-game seconds since the save was created, offline time included; drives day/night. */
  worldTimeSec: number
  /** epoch ms */
  lastSavedAt: number
  /** The player's name for the shop, shown on the roof sign; '' means the default. */
  shopName: string
  /** The visitor by the cart, if any. */
  visitor: Visitor | null
  /** Seconds of play until the next visitor; counts only once som-tam is open and nobody is visiting. */
  visitorTimerSec: number
  /** Seconds left on each active timed boost. */
  boosts: Partial<Record<TimedBoostId, number>>
  /** Seed for visitor rolls, apart from rngSeed so customer orders never change. */
  eventSeed: number
  farm: FarmState
  /** Ingredient stock; reset on prestige. */
  pantry: Record<IngredientId, number>
  /** Store purchases owned (cached from the store, which is the source of truth). */
  perks: Partial<Record<PerkId, true>>
  /** Rewarded ads watched on `day` (days since epoch, UTC); caps ads per day. */
  adsToday: { day: number; count: number }
  /** Ids of letters read, and of those whose gifts were taken. */
  mail: { read: string[]; claimed: string[] }
  /** Customers met; kept across moves. */
  album: Album
}

export interface Album {
  /** Characters unlocked, in the order they were met. */
  met: CharacterId[]
  /** Met but not yet looked at in the album: they get a "new" mark. */
  unseen: CharacterId[]
  /** Dishes served to each character, ever; 0 or missing means they haven't been served yet. */
  served: Partial<Record<CharacterId, number>>
}

export type GameEvent =
  | { type: 'customerArrived'; customer: Customer }
  | { type: 'cookStarted'; stationId: StationId; customerId: number }
  | { type: 'dishReady'; stationId: StationId; customerId: number }
  | { type: 'served'; stationId: StationId; customerId: number; amount: Decimal; marketCost: Decimal }
  | { type: 'customerLeft'; customerId: number }
  | { type: 'customerMet'; character: CharacterId }
  | { type: 'harvested'; from: { plot: number } | { pen: AnimalId }; crop: IngredientId; amount: number }
  | { type: 'visitorArrived'; boost: BoostId }
  | { type: 'visitorLeft' }
  | { type: 'boostClaimed'; boost: BoostId; cash: Decimal | null }
  | { type: 'boostEnded'; boost: TimedBoostId }
