import type { Decimal } from './decimal'

export type StationId = 'moo-ping' | 'som-tam' | 'pad-thai' | 'kuay-tiew' | 'cha-thai'
export type UpgradeId = 'seats' | 'promo' | 'tips'

export interface StationDef {
  id: StationId
  nameTh: string
  nameEn: string
  emoji: string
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
  /** Earnings needed in the current run before moving on. */
  prestigeRequirement: number
}

export interface UpgradeDef {
  id: UpgradeId
  baseCost: number
  growth: number
  maxLevel: number
}

export interface Customer {
  id: number
  stationId: StationId
  waitedSec: number
}

export interface StationState {
  /** 0 = locked */
  level: number
  hasChef: boolean
  cooking: { customerId: number; remainingSec: number } | null
  readyFor: number | null
}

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
  upgrades: Record<UpgradeId, number>
  hasWaiter: boolean
  hasManager: boolean
  queue: Customer[]
  spawnTimerSec: number
  /** epoch ms */
  lastSavedAt: number
}

export type GameEvent =
  | { type: 'customerArrived'; customer: Customer }
  | { type: 'cookStarted'; stationId: StationId; customerId: number }
  | { type: 'dishReady'; stationId: StationId; customerId: number }
  | { type: 'served'; stationId: StationId; customerId: number; amount: Decimal }
