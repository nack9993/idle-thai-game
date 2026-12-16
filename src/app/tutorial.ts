import { STATION_BY_ID } from '../core/data'
import type { Decimal } from '../core/decimal'
import { D } from '../core/decimal'
import { levelCost } from '../core/economy'
import { canPrestige } from '../core/offline'
import type { GameState, StationId } from '../core/types'

/**
 * First-session tutorial: a hand points at what to tap next, and the next step
 * shows once the last is done. Pure: every condition reads GameState only.
 */

export type StepId = 'cook' | 'serve' | 'level' | 'chef' | 'unlock' | 'farm'

/** What the hand points at: a slot on the cart, or a HUD element by its `data-tut`. */
export type Target = { station: StationId } | { dom: string }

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
    id: 'farm',
    dish: FIRST,
    need: () => null,
    waiting: () => false,
    done: (s) =>
      s.farm.plots.some((p) => p.crop !== null) ||
      Object.values(s.farm.pens).some((p) => p.startedAtSec !== null),
    targets: [{ dom: 'tab-farm' }],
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
  | { kind: 'wait'; step: Step }
  | { kind: 'goal'; step: Step; need: Decimal }
  | { kind: 'move' }
  | null

/**
 * What to show now: point at the step's target, a waiting note, or the cash still
 * needed. After the tutorial, a one-off hint when the first move becomes affordable.
 */
export function viewFor(progress: number, s: GameState, moveHintSeen: boolean): TutorialView {
  if (progress >= TUTORIAL_DONE) return !moveHintSeen && canPrestige(s) ? { kind: 'move' } : null
  const step = STEPS[progress]
  const need = step.need(s)
  if (need) return { kind: 'goal', step, need }
  if (step.waiting(s)) return { kind: 'wait', step }
  return { kind: 'point', step }
}

/** Nothing sold yet, so whoever opens this save has not got past the tutorial's first steps. */
export function beforeFirstSale(s: GameState): boolean {
  return s.stars === 0 && s.lifetimeEarned.eq(0)
}

/**
 * Stored progress: a step index, or the tutorial counts as done. A save made before the
 * tutorial existed has no value, so only a brand-new game starts it.
 */
export function parseProgress(raw: string | null, isNewGame: boolean): number {
  if (raw === null) return isNewGame ? 0 : TUTORIAL_DONE
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 ? Math.min(n, TUTORIAL_DONE) : TUTORIAL_DONE
}
