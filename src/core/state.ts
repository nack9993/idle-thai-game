import { initialEventSeed } from './boosts'
import { FIRST_VISITOR_SEC, INGREDIENT_IDS, START_PLOTS, STATIONS } from './data'
import { D } from './decimal'
import type { GameState, IngredientId, StationId, StationState } from './types'

export function createInitialState(nowMs: number, seed = 1): GameState {
  const stations = Object.fromEntries(
    STATIONS.map((def, i): [StationId, StationState] => [
      def.id,
      { level: i === 0 ? 1 : 0, hasChef: false, cooking: null, readyFor: null, readyMarketUnits: 0 },
    ]),
  ) as Record<StationId, StationState>
  return {
    version: 1,
    rngSeed: seed,
    nextCustomerId: 1,
    cash: D(0),
    lifetimeEarned: D(0),
    runEarned: D(0),
    stars: 0,
    locationIndex: 0,
    stations,
    upgrades: { seats: 0, promo: 0, tips: 0, shade: 0 },
    hasWaiter: false,
    hasManager: false,
    queue: [],
    spawnTimerSec: 0,
    worldTimeSec: 0,
    lastSavedAt: nowMs,
    shopName: '',
    visitor: null,
    visitorTimerSec: FIRST_VISITOR_SEC,
    boosts: {},
    eventSeed: initialEventSeed(seed),
    farm: {
      plots: Array.from({ length: START_PLOTS }, () => ({ crop: null, plantedAtSec: 0 })),
      pens: { pork: { startedAtSec: null }, poultry: { startedAtSec: null }, seafood: { startedAtSec: null } },
      fertilizer: 0,
      barn: 0,
      hasFarmhand: false,
    },
    pantry: Object.fromEntries(INGREDIENT_IDS.map((id) => [id, 0])) as Record<IngredientId, number>,
  }
}
