import { initialEventSeed } from './boosts'
import { STARTER_CHARACTERS } from './customers'
import { ANIMAL_IDS, dishFor, FIRST_VISITOR_SEC, INGREDIENT_IDS, RECIPES, START_PLOTS, STARTER_DISHES, STATIONS } from './data'
import { D } from './decimal'
import type { FarmState, GameState, IngredientId, StationId, StationState } from './types'

/** Stock a location opens with: STARTER_DISHES of its first station's dish. */
export function starterPantry(locationIndex: number): Record<IngredientId, number> {
  const recipe = RECIPES[dishFor(locationIndex, STATIONS[0].id).id]
  return Object.fromEntries(INGREDIENT_IDS.map((id) => [id, (recipe[id] ?? 0) * STARTER_DISHES])) as Record<IngredientId, number>
}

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
      pens: Object.fromEntries(ANIMAL_IDS.map((id) => [id, { startedAtSec: null }])) as FarmState['pens'],
      fertilizer: 0,
      barn: 0,
      hasFarmhand: false,
      plantHarvests: 0,
    },
    pantry: starterPantry(0),
    perks: {},
    adsToday: { day: 0, count: 0 },
    mail: { read: [], claimed: [] },
    album: { met: [...STARTER_CHARACTERS], unseen: [], served: {} },
  }
}
