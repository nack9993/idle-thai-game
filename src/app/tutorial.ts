import { CROPS, PLANT_IDS, STATION_BY_ID } from '../core/data'
import type { Decimal } from '../core/decimal'
import { D } from '../core/decimal'
import { levelCost } from '../core/economy'
import { isRipe, plotProgress } from '../core/farm'
import { canPrestige } from '../core/offline'
import type { GameState, StationId } from '../core/types'

/**
 * First-session tutorial: a hand points at what to tap next, and the next step
 * shows once the last is done. Pure: every condition reads GameState only,
 * except that `pantry` is ended by the UI, since looking at the pantry changes no state.
 */

export type StepId = 'cook' | 'serve' | 'level' | 'farm' | 'pantry' | 'chef' | 'unlock' | 'sow' | 'harvest'

/** A spot in the farm scene: a pen to feed, a plot the selected seed can go into, or a plot to harvest. */
export type FarmSpot = 'pen' | 'empty-plot' | 'ripe-plot'

/** What the hand points at: a slot on the cart, a spot on the farm, or a HUD element by its `data-tut`. */
export type Target = { station: StationId } | { farm: FarmSpot } | { dom: string }

export interface Step {
  id: StepId
  /** The dish the step talks about, named per location in the bubble. */
  dish: StationId
  /** Cash still needed before the step can be done; zero/null means do it now. */
  need(s: GameState): Decimal | null
  /** True while the step can't be acted on yet for a reason other than cash (e.g. the dish is cooking). */
  waiting(s: GameState): boolean
  done(s: GameState): boolean
  /** Candidates in order; the first one on screen wins. */
  targets: readonly Target[]
}

const FIRST: StationId = 'moo-ping'
const SECOND: StationId = 'som-tam'

const short = (s: GameState, cost: Decimal): Decimal | null => (s.cash.gte(cost) ? null : cost.sub(s.cash))

const sown = (s: GameState): boolean => s.farm.plots.some((p) => p.crop !== null)
/** A new game stocks only meat, so any plant in the pantry was harvested. */
const hasHarvest = (s: GameState): boolean => PLANT_IDS.some((id) => s.pantry[id] > 0)

/** Whole seconds until the first growing plot is ripe; 0 once one is, or when nothing is sown. */
function ripeInSec(s: GameState): number {
  const left = s.farm.plots.flatMap((p, i) => {
    if (!p.crop) return []
    return isRipe(s, i) ? 0 : Math.ceil((1 - plotProgress(s, i)) * CROPS[p.crop].growSec)
  })
  return left.length ? Math.min(...left) : 0
}

export const STEPS: readonly Step[] = [
  {
    id: 'cook',
    dish: FIRST,
    need: () => null,
    waiting: () => false,
    done: (s) => {
      const st = s.stations[FIRST]
      return st.cooking !== null || st.readyFor !== null || s.lifetimeEarned.gt(0)
    },
    targets: [{ station: FIRST }],
  },
  {
    id: 'serve',
    dish: FIRST,
    need: () => null,
    waiting: (s) => s.stations[FIRST].readyFor === null,
    done: (s) => s.lifetimeEarned.gt(0),
    targets: [{ station: FIRST }],
  },
  {
    id: 'level',
    dish: FIRST,
    need: (s) => short(s, levelCost(STATION_BY_ID[FIRST], s.stations[FIRST].level)),
    waiting: () => false,
    done: (s) => s.stations[FIRST].level >= 2,
    targets: [{ dom: `buy-${FIRST}` }, { dom: 'tab-shop' }, { dom: 'tab-manage' }],
  },
  // Before the chef, so the pigs grow while the player saves up. Sowing has to wait for the second dish:
  // no plant is in demand before it.
  {
    id: 'farm',
    dish: FIRST,
    need: () => null,
    waiting: () => false,
    done: (s) => Object.values(s.farm.pens).some((p) => p.startedAtSec !== null),
    targets: [{ farm: 'pen' }, { dom: 'tab-farm' }],
  },
  // Why the pigs matter: a dish short of stock buys at market and pays less.
  {
    id: 'pantry',
    dish: FIRST,
    need: () => null,
    waiting: () => false,
    done: () => false,
    targets: [{ dom: 'stock-pork' }, { dom: 'tab-pantry' }],
  },
  {
    id: 'chef',
    dish: FIRST,
    need: (s) => short(s, D(STATION_BY_ID[FIRST].chefCost)),
    waiting: () => false,
    done: (s) => s.stations[FIRST].hasChef,
    targets: [{ dom: `hire-chef-${FIRST}` }, { dom: 'tab-staff' }, { dom: 'tab-manage' }],
  },
  {
    id: 'unlock',
    dish: SECOND,
    need: (s) => short(s, levelCost(STATION_BY_ID[SECOND], 0)),
    waiting: () => false,
    done: (s) => s.stations[SECOND].level >= 1,
    targets: [{ dom: 'unlock-buy' }, { dom: `buy-${SECOND}` }, { station: SECOND }],
  },
  {
    id: 'sow',
    dish: SECOND,
    need: () => null,
    waiting: () => false,
    done: (s) => sown(s) || hasHarvest(s),
    // With a locked seed selected no plot can be sown, so the hand goes to one that can.
    targets: [{ farm: 'empty-plot' }, { dom: 'seed-open' }, { dom: 'tab-farm' }],
  },
  {
    id: 'harvest',
    dish: SECOND,
    need: () => null,
    waiting: (s) => ripeInSec(s) > 0,
    done: hasHarvest,
    targets: [{ farm: 'ripe-plot' }, { dom: 'tab-farm' }],
  },
]

/** Progress value once the tutorial is finished or skipped. */
export const TUTORIAL_DONE = STEPS.length

/** Moves past every step that is already done, so steps finished early never show. Never goes back. */
export function advance(progress: number, s: GameState): number {
  let p = Math.max(0, Math.min(TUTORIAL_DONE, progress))
  while (p < TUTORIAL_DONE && STEPS[p].done(s)) p++
  return p
}

export type TutorialView =
  | { kind: 'point'; step: Step }
  /** `sec`: how long the crop still needs; left out while a dish cooks. */
  | { kind: 'wait'; step: Step; sec?: number }
  | { kind: 'goal'; step: Step; need: Decimal }
  | { kind: 'move' }
  | null

/**
 * What to show now: point at the step's target, a waiting note, or the cash still
 * needed. After the tutorial, a one-off hint when the first move becomes affordable.
 */
export function viewFor(progress: number, s: GameState, moveHintSeen: boolean): TutorialView {
  if (progress >= TUTORIAL_DONE) return !moveHintSeen && canPrestige(s) ? { kind: 'move' } : null
  let step = STEPS[progress]
  // Nothing in the ground to wait for or harvest (e.g. the shop moved): sow again first.
  if (step.id === 'harvest' && !sown(s)) step = STEPS.find((x) => x.id === 'sow')!
  const need = step.need(s)
  if (need) return { kind: 'goal', step, need }
  if (step.waiting(s)) return step.id === 'harvest' ? { kind: 'wait', step, sec: ripeInSec(s) } : { kind: 'wait', step }
  return { kind: 'point', step }
}

/**
 * On the farm, whether to lead back to the shop: before the chef is hired only selling by hand earns,
 * and the locked dish is on the cart.
 */
export function leavesFarm(view: TutorialView): boolean {
  if (!view || view.kind === 'move') return false
  return view.step.id === 'chef' || (view.step.id === 'unlock' && view.kind === 'point')
}

/** Nothing sold yet, so whoever opens this save has not got past the tutorial's first steps. */
export function beforeFirstSale(s: GameState): boolean {
  return s.stars === 0 && s.lifetimeEarned.eq(0)
}

const DONE = 'done'
/** Progress used to be stored as an index: cook, serve, level, chef, unlock, farm. */
const LAST_NUMBERED = 5
const FARM = STEPS.findIndex((x) => x.id === 'farm')

/** Stored by step id, so steps added later never shift a saved value. */
export function serializeProgress(progress: number): string {
  return STEPS[progress]?.id ?? DONE
}

/**
 * Stored progress: a step id (or an index, from older versions), or the tutorial counts as done. A save made before the
 * tutorial existed has no value, so only a brand-new game starts it.
 */
export function parseProgress(raw: string | null, isNewGame: boolean): number {
  if (raw === null) return isNewGame ? 0 : TUTORIAL_DONE
  const i = STEPS.findIndex((x) => x.id === raw)
  if (i >= 0) return i
  // Past `level` they had not been asked to feed yet, so they go on from there; steps already done are skipped.
  return /^\d+$/.test(raw) && Number(raw) <= LAST_NUMBERED ? Math.min(Number(raw), FARM) : TUTORIAL_DONE
}
