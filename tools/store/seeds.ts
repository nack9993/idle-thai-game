import { createInitialState } from '../../src/core/state'
import { serialize } from '../../src/core/save'
import { D } from '../../src/core/decimal'
import { DAY_SEC, DAY_START_HOUR, INGREDIENT_IDS } from '../../src/core/data'
import type { GameState } from '../../src/core/types'

interface SeedOptions {
  cash?: number
  run?: number
  /** Level of the first station; each next one is 2 lower. */
  level?: number
  deco?: number
}

const CROPS = ['basil', 'chili', 'papaya', 'garlic', 'lime', 'rice', 'cucumber', 'shallot', 'banana'] as const

/** A staffed, stocked shop at `location`, at `hour` on day 4, with a full farm. */
function seed(location: number, hour: number, o: SeedOptions = {}): string {
  // The save is dated ahead of now so no offline-income popup covers the shot.
  const s: GameState = createInitialState(Date.now() + 900_000, 11 + location)
  s.locationIndex = location
  s.shopName = 'ริมทาง'
  s.cash = D(o.cash ?? 48_200 * 8 ** location)
  s.lifetimeEarned = D(9e5 * 10 ** location)
  s.runEarned = D(o.run ?? 3e5 * 8 ** location)
  s.stars = location * 4
  Object.values(s.stations).forEach((station, n) => {
    station.level = (o.level ?? 14) - n * 2
    station.hasChef = true
  })
  const upgrades = s.upgrades as Record<string, number>
  for (const id in upgrades) upgrades[id] = o.deco ?? 3
  s.hasWaiter = true
  s.hasManager = true
  s.visitorTimerSec = 9999
  s.perks = { starter: true }
  for (const id of INGREDIENT_IDS) s.pantry[id] = 240
  s.worldTimeSec = (((hour - DAY_START_HOUR + 24) % 24) / 24 + 3) * DAY_SEC
  s.farm.plots = CROPS.map((crop, n) => ({ crop, level: 2, startedAtSec: s.worldTimeSec - (n === 4 ? 20 : 900) }))
  s.farm.barn = 1
  s.farm.hasFarmhand = true
  for (const pen of Object.values(s.farm.pens)) if (pen) Object.assign(pen, { level: 2, startedAtSec: s.worldTimeSec - 40 })
  return serialize(s)
}

export const seeds = () => ({
  soi: seed(0, 10, { level: 18 }),
  farm: seed(0, 14),
  night: seed(3, 20.5),
  map: seed(2, 12, { cash: 3.1e10, run: 4e10 }),
  deco: seed(1, 16, { deco: 2 }),
  mall: seed(4, 11),
})

export type Scene = keyof ReturnType<typeof seeds>
