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
export const INGREDIENT_IDS: readonly IngredientId[] = ['pork', 'poultry', 'seafood', 'rice', 'flour', 'herb', 'fruit', 'papaya', 'tea']
export const ANIMAL_IDS: readonly AnimalId[] = ['pork', 'poultry', 'seafood']
export const PLANT_IDS: readonly PlantId[] = ['rice', 'flour', 'herb', 'fruit', 'papaya', 'tea']
/** Left-to-right order of the pens on the farm screen. */
export const PEN_ORDER: readonly AnimalId[] = ['pork', 'seafood', 'poultry']

/** Ingredient units per dish. Content: edit freely, keep every dish at 1-3 units. */
export const RECIPES: Record<DishId, Recipe> = {
  // soi
  'moo-ping': { pork: 1 },
  'som-tam': { herb: 1, papaya: 1 },
  'pad-thai': { flour: 1, poultry: 1, herb: 1 },
  'kuay-tiew': { flour: 1, pork: 1, herb: 1 },
  'cha-thai': { tea: 2 },
  // talad-nat
  'luk-chin-ping': { pork: 1 },
  'kai-tod': { poultry: 1, flour: 1 },
  'hoi-tod': { seafood: 1, poultry: 1 },
  roti: { flour: 1, poultry: 1, fruit: 1 },
  'taengmo-pun': { fruit: 2 },
  // tuek-thaew
  'khao-man-kai': { rice: 1, poultry: 1 },
  'khao-kha-moo': { rice: 1, pork: 1 },
  kaprao: { rice: 1, pork: 1, herb: 1 },
  'tom-yum-kung': { seafood: 1, herb: 2 },
  oliang: { tea: 2 },
  // yaowarat
  'khanom-jeeb': { pork: 1, flour: 1 },
  'ped-yang': { poultry: 1, rice: 1 },
  'kuay-jap': { flour: 1, pork: 1 },
  'khao-moo-daeng': { rice: 1, pork: 1, herb: 1 },
  'bua-loy': { flour: 1, fruit: 1 },
  // hang
  'khao-soi': { flour: 1, poultry: 1, herb: 1 },
  massaman: { poultry: 1, fruit: 1, herb: 1 },
  'poo-pad-pong-karee': { seafood: 1, poultry: 1, rice: 1 },
  'khao-niao-mamuang': { rice: 1, fruit: 2 },
  'cha-thai-pun': { tea: 2 },
}

/** Sized for a hand farmer harvesting every ~150 s (tools/sim.ts --farm-every); fast crops pay off with a farmhand. */
export const CROPS: Record<IngredientId, CropDef> = {
  herb: { id: 'herb', nameTh: 'ผัก', nameEn: 'Herbs', growSec: 30, yield: 60 },
  fruit: { id: 'fruit', nameTh: 'ผลไม้', nameEn: 'Fruit', growSec: 45, yield: 60 },
  papaya: { id: 'papaya', nameTh: 'มะละกอ', nameEn: 'Papaya', growSec: 45, yield: 60 },
  tea: { id: 'tea', nameTh: 'ชา', nameEn: 'Tea', growSec: 60, yield: 60 },
  rice: { id: 'rice', nameTh: 'ข้าว', nameEn: 'Rice', growSec: 90, yield: 24 },
  flour: { id: 'flour', nameTh: 'แป้ง', nameEn: 'Flour', growSec: 90, yield: 60 },
  poultry: { id: 'poultry', nameTh: 'ไก่', nameEn: 'Chicken', growSec: 90, yield: 60 },
  pork: { id: 'pork', nameTh: 'หมู', nameEn: 'Pork', growSec: 90, yield: 60 },
  seafood: { id: 'seafood', nameTh: 'ทะเล', nameEn: 'Seafood', growSec: 120, yield: 24 },
}

/** Share of a dish's payout charged for units bought at market instead of taken from the pantry. */
export const MARKET_SHARE = 0.3
/**
 * Share of an ingredient's market value paid when the player sells it from the pantry. Kept small:
 * a full single-crop farm grows far more than dishes use, and at 0.25 selling it out-earned the shop 5-7x.
 */
export const SELL_SHARE = 0.02
export const START_PLOTS = 2
export const MAX_PLOTS = 9
/** Price of the next plot; index = plots owned - START_PLOTS. */
export const PLOT_COSTS: readonly number[] = [10, 75, 1000, 15000, 60000, 250000, 1e6]

/** Fertilizer tier value = yield multiplier; barn tier value = pantry cap per ingredient. */
export const FARM_UPGRADES: Record<FarmUpgradeId, { tiers: readonly DecorTier[] }> = {
  fertilizer: { tiers: tiers([300, 1.5], [20000, 2.5], [1e6, 4]) },
  barn: { tiers: tiers([300, 100], [10000, 150], [3e5, 500]) },
}
export const BASE_PANTRY_CAP = 60
/** Each location opens with enough stock for this many of its first dish, so early sales pay in full. */
export const STARTER_DISHES = 15
export const FARMHAND_COST = 25000
