import type { LocationDef, StationDef, StationId, UpgradeDef, UpgradeId } from './types'

// Balance knobs. Tuned by tools/sim.ts + tests/core/balance.test.ts.
export const STATIONS: readonly StationDef[] = [
  { id: 'moo-ping', nameTh: 'หมูปิ้ง', nameEn: 'Grilled Pork', emoji: '🍢', unlockCost: 0, baseProfit: 1, baseCookSec: 2, baseLevelCost: 5, levelCostGrowth: 1.15, chefCost: 25 },
  { id: 'som-tam', nameTh: 'ส้มตำ', nameEn: 'Papaya Salad', emoji: '🥗', unlockCost: 100, baseProfit: 8, baseCookSec: 4, baseLevelCost: 60, levelCostGrowth: 1.15, chefCost: 300 },
  { id: 'pad-thai', nameTh: 'ผัดไทย', nameEn: 'Pad Thai', emoji: '🍜', unlockCost: 1500, baseProfit: 60, baseCookSec: 6, baseLevelCost: 800, levelCostGrowth: 1.15, chefCost: 4000 },
  { id: 'kuay-tiew', nameTh: 'ก๋วยเตี๋ยว', nameEn: 'Noodle Soup', emoji: '🍲', unlockCost: 20000, baseProfit: 450, baseCookSec: 8, baseLevelCost: 10000, levelCostGrowth: 1.15, chefCost: 50000 },
  { id: 'cha-thai', nameTh: 'ชาไทย', nameEn: 'Thai Tea', emoji: '🧋', unlockCost: 250000, baseProfit: 3000, baseCookSec: 5, baseLevelCost: 120000, levelCostGrowth: 1.15, chefCost: 600000 },
]

export const STATION_BY_ID = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<StationId, StationDef>

export const LOCATIONS: readonly LocationDef[] = [
  { id: 'soi', nameTh: 'ซอยหน้าบ้าน', nameEn: 'Home Alley', profitMultiplier: 1, prestigeRequirement: 1e6 },
  { id: 'talad-nat', nameTh: 'ตลาดนัด', nameEn: 'Night Market', profitMultiplier: 3, prestigeRequirement: 1e8 },
  { id: 'tuek-thaew', nameTh: 'ตึกแถว', nameEn: 'Shophouse', profitMultiplier: 9, prestigeRequirement: 1e10 },
  { id: 'yaowarat', nameTh: 'เยาวราช', nameEn: 'Yaowarat', profitMultiplier: 27, prestigeRequirement: 1e12 },
  { id: 'hang', nameTh: 'ห้าง', nameEn: 'Mall', profitMultiplier: 81, prestigeRequirement: Infinity },
]

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  seats: { id: 'seats', baseCost: 50, growth: 3, maxLevel: 7 },
  promo: { id: 'promo', baseCost: 100, growth: 2.5, maxLevel: 20 },
  tips: { id: 'tips', baseCost: 200, growth: 2.2, maxLevel: 20 },
}

export const WAITER_COST = 500
export const MANAGER_COST = 5000
export const BASE_SEATS = 3
export const BASE_SPAWN_SEC = 3
export const MILESTONES = [25, 50, 100] as const
export const BASE_OFFLINE_CAP_SEC = 7200
export const STEP_SEC = 0.1
