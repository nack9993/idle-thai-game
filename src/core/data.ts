import type {
  AnimalId, CropDef, DecorTier, DishDef, DishId, FarmUpgradeId, IngredientId, LocationDef, PlantId, Recipe,
  StationDef, StationId, UpgradeDef, UpgradeId,
} from './types'

// Balance knobs. Tuned by tools/sim.ts + tests/core/balance.test.ts.
export const STATIONS: readonly StationDef[] = [
  { id: 'moo-ping', unlockCost: 0, baseProfit: 1, baseCookSec: 2, baseLevelCost: 5, levelCostGrowth: 1.15, chefCost: 25 },
  { id: 'som-tam', unlockCost: 120, baseProfit: 8, baseCookSec: 4, baseLevelCost: 60, levelCostGrowth: 1.15, chefCost: 300 },
  { id: 'pad-thai', unlockCost: 700, baseProfit: 60, baseCookSec: 6, baseLevelCost: 800, levelCostGrowth: 1.15, chefCost: 4000 },
  { id: 'kuay-tiew', unlockCost: 5000, baseProfit: 450, baseCookSec: 8, baseLevelCost: 10000, levelCostGrowth: 1.15, chefCost: 50000 },
  { id: 'cha-thai', unlockCost: 25000, baseProfit: 3000, baseCookSec: 5, baseLevelCost: 120000, levelCostGrowth: 1.15, chefCost: 600000 },
]

export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<StationId, StationDef>

export const LOCATIONS: readonly LocationDef[] = [
  { id: 'soi', nameTh: 'ซอยหน้าบ้าน', nameEn: 'Home Alley', profitMultiplier: 1, leaseCost: 0 },
  { id: 'talad-nat', nameTh: 'ตลาดนัด', nameEn: 'Night Market', profitMultiplier: 3, leaseCost: 4e7 },
  { id: 'tuek-thaew', nameTh: 'ตึกแถว', nameEn: 'Shophouse', profitMultiplier: 9, leaseCost: 3e9 },
  { id: 'yaowarat', nameTh: 'เยาวราช', nameEn: 'Yaowarat', profitMultiplier: 27, leaseCost: 2.5e10 },
  { id: 'hang', nameTh: 'ห้าง', nameEn: 'Mall', profitMultiplier: 81, leaseCost: 2.5e11 },
]

type Menu = Record<StationId, DishDef>
const dish = (id: DishDef['id'], nameTh: string, nameEn: string): DishDef => ({ id, nameTh, nameEn })

/** Each location's menu, keyed by location id then station slot. Cosmetic: slots keep their balance numbers. */
export const MENUS: Record<string, Menu> = {
  soi: {
    'moo-ping': dish('moo-ping', 'หมูปิ้ง', 'Grilled Pork'),
    'som-tam': dish('som-tam', 'ส้มตำ', 'Papaya Salad'),
    'pad-thai': dish('pad-thai', 'ผัดไทย', 'Pad Thai'),
    'kuay-tiew': dish('kuay-tiew', 'ก๋วยเตี๋ยว', 'Noodle Soup'),
    'cha-thai': dish('cha-thai', 'ชาไทย', 'Thai Tea'),
  },
  'talad-nat': {
    'moo-ping': dish('luk-chin-ping', 'ลูกชิ้นปิ้ง', 'Grilled Meatballs'),
    'som-tam': dish('kai-tod', 'ไก่ทอด', 'Fried Chicken'),
    'pad-thai': dish('hoi-tod', 'หอยทอด', 'Oyster Omelette'),
    'kuay-tiew': dish('roti', 'โรตี', 'Roti'),
    'cha-thai': dish('taengmo-pun', 'น้ำแตงโมปั่น', 'Watermelon Shake'),
  },
  'tuek-thaew': {
    'moo-ping': dish('khao-man-kai', 'ข้าวมันไก่', 'Chicken Rice'),
    'som-tam': dish('khao-kha-moo', 'ข้าวขาหมู', 'Braised Pork Leg'),
    'pad-thai': dish('kaprao', 'กะเพรา', 'Holy Basil Stir-fry'),
    'kuay-tiew': dish('tom-yum-kung', 'ต้มยำกุ้ง', 'Tom Yum Goong'),
    'cha-thai': dish('oliang', 'โอเลี้ยง', 'Oliang'),
  },
  yaowarat: {
    'moo-ping': dish('khanom-jeeb', 'ขนมจีบ', 'Shumai'),
    'som-tam': dish('ped-yang', 'เป็ดย่าง', 'Roast Duck'),
    'pad-thai': dish('kuay-jap', 'ก๋วยจั๊บ', 'Rolled Noodle Soup'),
    'kuay-tiew': dish('khao-moo-daeng', 'ข้าวหมูแดง', 'Red Pork Rice'),
    'cha-thai': dish('bua-loy', 'บัวลอย', 'Bua Loy'),
  },
  hang: {
    'moo-ping': dish('khao-soi', 'ข้าวซอย', 'Khao Soi'),
    'som-tam': dish('massaman', 'มัสมั่น', 'Massaman Curry'),
    'pad-thai': dish('poo-pad-pong-karee', 'ปูผัดผงกะหรี่', 'Curry Crab'),
    'kuay-tiew': dish('khao-niao-mamuang', 'ข้าวเหนียวมะม่วง', 'Mango Sticky Rice'),
    'cha-thai': dish('cha-thai-pun', 'ชาไทยปั่น', 'Thai Tea Frappe'),
  },
}

/** The dish a station slot sells at a location. Out-of-range indexes clamp to the last location. */
export function dishFor(locationIndex: number, slot: StationId): DishDef {
  const loc = LOCATIONS[Math.min(Math.max(0, locationIndex), LOCATIONS.length - 1)]
  return MENUS[loc.id][slot]
}

const tiers = (...t: [cost: number, value: number][]) => t.map(([cost, value]) => ({ cost, value }))

/** Shop decor, three tiers each. Values are totals at that tier, not increments. */
export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  seats: { id: 'seats', tiers: tiers([50, 2], [2000, 4], [60000, 7]) },
  // Tier 3 of promo/tips is priced for later locations; in the first run it lands near the move.
  promo: { id: 'promo', tiers: tiers([100, 1.5], [20000, 2.5], [5e6, 6]) },
  tips: { id: 'tips', tiers: tiers([200, 1.25], [40000, 1.6], [1e7, 3]) },
  shade: { id: 'shade', tiers: tiers([150, 15], [4000, 30], [100000, 60]) },
}

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[]

export const WAITER_COST = 500
export const MANAGER_COST = 5000
export const BASE_SEATS = 3
/** Seconds a customer waits for their order to be started before walking out, before shade decor. */
export const BASE_PATIENCE_SEC = 45
export const BASE_SPAWN_SEC = 3
/** Seconds a new customer takes to walk up to the cart; they can't order until they get there. */
export const WALK_IN_SEC = 1.5
export const MILESTONES = [25, 50, 100] as const
export const BASE_OFFLINE_CAP_SEC = 7200
/** Offline cap with the starter pack. */
export const STARTER_OFFLINE_CAP_SEC = 6 * 3600

// Monetization.
/** Rewarded ads a player can watch per day, all placements together. */
export const AD_DAILY_CAP = 15
/** Hours of income each time-warp pack pays. */
export const TIME_WARP_HOURS = [4, 12, 24] as const
export const STEP_SEC = 0.1
/** Real seconds per in-game day (day/night is visual only). */
export const DAY_SEC = 600
/** In-game hour a new save starts at. */
export const DAY_START_HOUR = 6

// Visitors and boosts.
/** Seconds of play (after som-tam opens) before the first visitor. */
export const FIRST_VISITOR_SEC = 180
/** Gap between visitors, rolled uniformly in [MIN, MAX]. */
export const VISITOR_MIN_SEC = 180
export const VISITOR_MAX_SEC = 360
/** How long an ignored visitor waits before walking off. */
export const VISITOR_STAY_SEC = 20
/** How long a timed boost lasts. */
export const BOOST_SEC = 120
/** The cash boost pays this many seconds of current income. */
export const CASH_BOOST_SEC = 300
/** How strong a timed boost is: income ×, customers ×, cooking ×. */
export const BOOST_FACTOR = 2

// Farm and ingredients.
export const ANIMAL_IDS: readonly AnimalId[] = ['pork', 'poultry', 'shrimp', 'oyster', 'duck', 'crab']
export const PLANT_IDS: readonly PlantId[] = [
  'rice', 'flour', 'basil', 'chili', 'garlic', 'shallot', 'lime', 'lemongrass',
  'cucumber', 'papaya', 'watermelon', 'banana', 'mango', 'coconut', 'tea', 'coffee',
]
export const INGREDIENT_IDS: readonly IngredientId[] = [...ANIMAL_IDS, ...PLANT_IDS]
/** Left-to-right order of the pens on the farm screen; a location shows only the ones its menu uses. */
export const PEN_ORDER: readonly AnimalId[] = ['pork', 'shrimp', 'oyster', 'crab', 'duck', 'poultry']

/** Ingredient units per dish. Content: edit freely, keep every dish at 1-3 units. */
export const RECIPES: Record<DishId, Recipe> = {
  // soi
  'moo-ping': { pork: 1 },
  'som-tam': { papaya: 1, chili: 1 },
  'pad-thai': { flour: 1, shrimp: 1, poultry: 1 },
  'kuay-tiew': { flour: 1, pork: 1, garlic: 1 },
  'cha-thai': { tea: 2 },
  // talad-nat
  'luk-chin-ping': { pork: 1 },
  'kai-tod': { poultry: 1, flour: 1 },
  'hoi-tod': { oyster: 1, flour: 1, poultry: 1 },
  roti: { flour: 1, poultry: 1, banana: 1 },
  'taengmo-pun': { watermelon: 2 },
  // tuek-thaew
  'khao-man-kai': { rice: 1, poultry: 1, cucumber: 1 },
  'khao-kha-moo': { rice: 1, pork: 1 },
  kaprao: { rice: 1, pork: 1, basil: 1 },
  'tom-yum-kung': { shrimp: 1, lemongrass: 1, lime: 1 },
  oliang: { coffee: 2 },
  // yaowarat
  'khanom-jeeb': { pork: 1, flour: 1 },
  'ped-yang': { duck: 1, rice: 1 },
  'kuay-jap': { flour: 1, pork: 1 },
  'khao-moo-daeng': { rice: 1, pork: 1, cucumber: 1 },
  'bua-loy': { flour: 1, coconut: 1, poultry: 1 },
  // hang
  'khao-soi': { flour: 1, poultry: 1, shallot: 1 },
  massaman: { poultry: 1, coconut: 1 },
  'poo-pad-pong-karee': { crab: 1, poultry: 1, shallot: 1 },
  'khao-niao-mamuang': { rice: 1, mango: 1, coconut: 1 },
  'cha-thai-pun': { tea: 2 },
}

/** Every ingredient a location's five dishes use, in the order the dishes unlock (then recipe order). */
export function locationIngredients(locationIndex: number): IngredientId[] {
  const used = STATIONS.flatMap(({ id }) => Object.keys(RECIPES[dishFor(locationIndex, id).id]) as IngredientId[])
  return [...new Set(used)]
}

/** The plots a location shows, one per plant its menu uses, in the order its dishes unlock. */
export function plotsFor(locationIndex: number): PlantId[] {
  return locationIngredients(locationIndex).filter((id): id is PlantId => (PLANT_IDS as readonly string[]).includes(id))
}

/** The pens a location shows: the animals its menu uses, in PEN_ORDER. */
export function pensFor(locationIndex: number): AnimalId[] {
  const used = new Set(locationIngredients(locationIndex))
  return PEN_ORDER.filter((a) => used.has(a))
}

const crop = (id: IngredientId, nameTh: string, nameEn: string, growSec: number, cost: number): CropDef =>
  ({ id, nameTh, nameEn, growSec, cost })

/**
 * Seconds per unit at level 1 and the price of the plant (animal) at the first location. Pork is cheap
 * so the tutorial's first purchase is easy.
 */
export const CROPS: Record<IngredientId, CropDef> = {
  pork: crop('pork', 'หมู', 'Pork', 10, 10),
  poultry: crop('poultry', 'ไก่/ไข่', 'Chicken & Eggs', 10, 40),
  shrimp: crop('shrimp', 'กุ้ง', 'Shrimp', 12, 80),
  oyster: crop('oyster', 'หอย', 'Oysters', 12, 80),
  duck: crop('duck', 'เป็ด', 'Duck', 10, 60),
  crab: crop('crab', 'ปู', 'Crab', 12, 100),
  rice: crop('rice', 'ข้าว', 'Rice', 8, 30),
  flour: crop('flour', 'แป้ง/เส้น', 'Flour & Noodles', 8, 40),
  basil: crop('basil', 'กะเพรา', 'Holy Basil', 5, 20),
  chili: crop('chili', 'พริก', 'Chili', 5, 20),
  garlic: crop('garlic', 'กระเทียม', 'Garlic', 8, 30),
  shallot: crop('shallot', 'หอมแดง', 'Shallots', 8, 30),
  lime: crop('lime', 'มะนาว', 'Lime', 8, 35),
  lemongrass: crop('lemongrass', 'ตะไคร้', 'Lemongrass', 5, 25),
  cucumber: crop('cucumber', 'แตงกวา', 'Cucumber', 5, 25),
  papaya: crop('papaya', 'มะละกอ', 'Papaya', 8, 40),
  watermelon: crop('watermelon', 'แตงโม', 'Watermelon', 8, 40),
  banana: crop('banana', 'กล้วย', 'Banana', 10, 50),
  mango: crop('mango', 'มะม่วง', 'Mango', 10, 60),
  coconut: crop('coconut', 'มะพร้าว', 'Coconut', 10, 50),
  tea: crop('tea', 'ชา/นม', 'Tea & Milk', 10, 50),
  coffee: crop('coffee', 'กาแฟ', 'Coffee', 10, 60),
}
/** Growth cycles a plant (animal) piles up before it stops and waits to be collected. */
export const STORE_CYCLES = 10
/** Highest level; a plant makes `level` units per cycle. */
export const MAX_FARM_LEVEL = 5
/** Price of the next level as a multiple of the plant's cost; index = current level - 1. */
export const LEVEL_COST_MULT: readonly number[] = [2, 20, 200, 2000]

/** Share of a dish's payout charged for units bought at market instead of taken from the pantry. */
export const MARKET_SHARE = 0.3
/**
 * Share of an ingredient's market value paid when the player sells it from the pantry. Kept small:
 * a full single-crop farm grows far more than dishes use, and at 0.25 selling it out-earned the shop 5-7x.
 */
export const SELL_SHARE = 0.02

/** Barn tier value = pantry cap per ingredient. */
export const FARM_UPGRADES: Record<FarmUpgradeId, { tiers: readonly DecorTier[] }> = {
  barn: { tiers: tiers([300, 100], [10000, 150], [3e5, 500]) },
}
export const BASE_PANTRY_CAP = 60
/** Each location opens with enough stock for this many of its first dish, so early sales pay in full. */
export const STARTER_DISHES = 15
/** Dishes' worth of ingredients put in the pantry when a dish is opened, so its first orders don't empty the shelf. */
export const UNLOCK_DISHES = 10
export const FARMHAND_COST = 25000

/** The most plots any location shows. */
export const MAX_PLOTS = Math.max(...LOCATIONS.map((_, i) => plotsFor(i).length))
