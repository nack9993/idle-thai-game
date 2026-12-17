import { tickBoosts } from './boosts'
import { STATION_BY_ID, STATIONS, WALK_IN_SEC } from './data'
import { cookSecFor, globalMultiplier, marketFactor, patienceSec, profitPerDish, seatCapacity, spawnIntervalSec } from './economy'
import { customerIdentity } from './customers'
import { D } from './decimal'
import { drawIngredients, farmhandPass, recipeFor, recipeUnits } from './farm'
import { nextRandom } from './rng'
import type { Customer, GameEvent, GameState, StationId } from './types'

function isAssigned(s: GameState, customerId: number): boolean {
  return STATIONS.some(({ id }) => {
    const st = s.stations[id]
    return st.cooking?.customerId === customerId || st.readyFor === customerId
  })
}

function nextWaitingCustomer(s: GameState, id: StationId, customerId?: number): Customer | undefined {
  return s.queue.find((c) => c.stationId === id && (customerId === undefined || c.id === customerId) && c.walkInSec <= 0 && !isAssigned(s, c.id))
}

/** Starts cooking for the oldest unassigned matching customer, or for `customerId` only, if the station is idle. */
export function startCooking(s: GameState, id: StationId, customerId?: number): GameEvent[] {
  const st = s.stations[id]
  if (st.level === 0 || st.cooking || st.readyFor !== null) return []
  const customer = nextWaitingCustomer(s, id, customerId)
  if (!customer) return []
  st.cooking = {
    customerId: customer.id, remainingSec: cookSecFor(s, STATION_BY_ID[id], st.level),
    marketUnits: drawIngredients(s, recipeFor(s, id)),
  }
  return [{ type: 'cookStarted', stationId: id, customerId: customer.id }]
}

/** Serves the ready dish at a station and credits the earnings. */
export function serve(s: GameState, id: StationId): GameEvent[] {
  const st = s.stations[id]
  const customerId = st.readyFor
  if (customerId === null) return []
  s.queue = s.queue.filter((c) => c.id !== customerId)
  st.readyFor = null
  const gross = profitPerDish(STATION_BY_ID[id], st.level).mul(globalMultiplier(s))
  const marketUnits = st.readyMarketUnits
  st.readyMarketUnits = 0
  const amount = marketUnits > 0 ? gross.mul(marketFactor(marketUnits, recipeUnits(recipeFor(s, id)))) : gross
  const marketCost = marketUnits > 0 ? gross.sub(amount) : D(0)
  s.cash = s.cash.add(amount)
  s.lifetimeEarned = s.lifetimeEarned.add(amount)
  s.runEarned = s.runEarned.add(amount)
  return [{ type: 'served', stationId: id, customerId, amount, marketCost }]
}

function spawn(s: GameState, dt: number, events: GameEvent[]): void {
  s.spawnTimerSec += dt
  const interval = spawnIntervalSec(s)
  while (s.spawnTimerSec >= interval) {
    s.spawnTimerSec -= interval
    if (s.queue.length >= seatCapacity(s)) continue
    const unlocked = STATIONS.filter(({ id }) => s.stations[id].level > 0)
    const [r, seed] = nextRandom(s.rngSeed)
    s.rngSeed = seed
    const id = s.nextCustomerId++
    const customer: Customer = {
      id,
      stationId: unlocked[Math.floor(r * unlocked.length)].id,
      ...customerIdentity(s.rngSeed, id),
      waitedSec: 0,
      // They arrived spawnTimerSec ago, partway through this tick.
      walkInSec: WALK_IN_SEC - s.spawnTimerSec > 1e-9 ? WALK_IN_SEC - s.spawnTimerSec : 0,
    }
    s.queue.push(customer)
    events.push({ type: 'customerArrived', customer: { ...customer } })
  }
}

export function tick(s: GameState, dtSec: number): GameEvent[] {
  const events: GameEvent[] = []
  s.worldTimeSec += dtSec
  tickBoosts(s, dtSec, events)
  events.push(...farmhandPass(s))
  // Customers still walking up at the start of the tick don't lose patience this tick.
  const walking = new Set<number>()
  for (const c of s.queue) {
    if (c.walkInSec <= 0) continue
    walking.add(c.id)
    c.walkInSec -= dtSec
    if (c.walkInSec <= 1e-9) c.walkInSec = 0
  }
  spawn(s, dtSec, events)

  for (const { id } of STATIONS) {
    const st = s.stations[id]
    if (!st.cooking) continue
    st.cooking.remainingSec -= dtSec
    if (st.cooking.remainingSec <= 1e-9) {
      st.readyFor = st.cooking.customerId
      st.readyMarketUnits = st.cooking.marketUnits
      st.cooking = null
      events.push({ type: 'dishReady', stationId: id, customerId: st.readyFor })
    }
  }

  if (s.hasWaiter) for (const { id } of STATIONS) events.push(...serve(s, id))

  for (const { id } of STATIONS) if (s.stations[id].hasChef) events.push(...startCooking(s, id))

  // Patience only drains once they're at the cart and nobody is making their order.
  const left: Customer[] = []
  const patience = patienceSec(s)
  for (const c of s.queue) {
    if (c.walkInSec > 0 || walking.has(c.id) || isAssigned(s, c.id)) continue
    c.waitedSec += dtSec
    if (c.waitedSec >= patience) left.push(c)
  }
  if (left.length > 0) {
    s.queue = s.queue.filter((c) => !left.includes(c))
    for (const c of left) events.push({ type: 'customerLeft', customerId: c.id })
  }
  return events
}
