import { STEP_SEC } from '../core/data'
import { D, type Decimal } from '../core/decimal'
import { applyOffline } from '../core/offline'
import { deserialize, serialize } from '../core/save'
import { createInitialState } from '../core/state'
import { tick } from '../core/tick'
import type { GameEvent, GameState } from '../core/types'
import type { KeyValueStore } from '../platform/storage'

export const SAVE_KEY = 'sfi.save'
export const CORRUPT_KEY = 'sfi.save.corrupt'
export const MAX_STEPS_PER_FRAME = 50
export const AUTOSAVE_SEC = 10

const EPS = 1e-9

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

export class GameController {
  state: GameState
  /** Total simulation steps run; for diagnostics and tests. */
  stepCount = 0
  private accumulator = 0
  private sinceSave = 0

  constructor(
    private readonly store: KeyValueStore,
    private readonly now: () => number,
  ) {
    this.state = createInitialState(now())
  }

  /** Loads the save; `isNew` is true when there was none (or it was corrupt) and a fresh game began. */
  async load(): Promise<{ offline: { seconds: number; earned: Decimal }; isNew: boolean }> {
    const raw = await this.store.get(SAVE_KEY)
    const loaded = raw === null ? null : deserialize(raw)
    if (raw !== null && loaded === null) await this.store.set(CORRUPT_KEY, raw)
    if (!loaded) {
      this.state = createInitialState(this.now(), randomSeed())
      return { offline: { seconds: 0, earned: D(0) }, isNew: true }
    }
    this.state = loaded
    return { offline: applyOffline(this.state, this.now()), isNew: false }
  }

  /** Erases all progress: a brand-new game replaces the save immediately. */
  async reset(): Promise<void> {
    this.state = createInitialState(this.now(), randomSeed())
    this.accumulator = 0
    this.sinceSave = 0
    await this.save()
  }

  /** Advances the simulation by real elapsed time; long gaps are dropped (offline covers them). */
  frame(dtSec: number): GameEvent[] {
    const events: GameEvent[] = []
    this.accumulator += Math.max(0, dtSec)
    let steps = 0
    while (this.accumulator >= STEP_SEC - EPS && steps < MAX_STEPS_PER_FRAME) {
      this.accumulator -= STEP_SEC
      events.push(...tick(this.state, STEP_SEC))
      steps++
      this.stepCount++
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0
    this.accumulator = Math.max(0, this.accumulator)

    this.sinceSave += steps * STEP_SEC
    if (this.sinceSave >= AUTOSAVE_SEC - EPS) {
      this.sinceSave = 0
      void this.save()
    }
    return events
  }

  async save(): Promise<void> {
    this.state.lastSavedAt = this.now()
    await this.store.set(SAVE_KEY, serialize(this.state))
  }

  dispatch<T>(fn: (s: GameState) => T): T {
    return fn(this.state)
  }
}
