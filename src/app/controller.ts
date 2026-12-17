import { STEP_SEC } from '../core/data'
import { D, type Decimal } from '../core/decimal'
import { applyOffline } from '../core/offline'
import { checksum, deserialize, serialize } from '../core/save'
import { beforeFirstSale } from './tutorial'
import { createInitialState } from '../core/state'
import { tick } from '../core/tick'
import type { GameEvent, GameState } from '../core/types'
import type { KeyValueStore } from '../platform/storage'

export const SAVE_KEY = 'sfi.save'
export const CORRUPT_KEY = 'sfi.save.corrupt'
export const REPLACED_KEY = 'sfi.save.replaced'
/** The cloud save this device last pushed or adopted, as `{ uid, sum }` with `sum = checksum(blob)`. */
export const CLOUD_BASE_KEY = 'sfi.cloud.base'
export const MAX_STEPS_PER_FRAME = 50
export const AUTOSAVE_SEC = 10

const EPS = 1e-9

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

export type CloudBase = { uid: string; sum: string }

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

  /**
   * Loads the save; `isNew` is true when there was none (or it was corrupt) and a fresh game began.
   * A new game can be saved before play starts (e.g. the app is hidden during the opening story): a
   * save whose shop was never named and never sold anything comes from there, so it counts as none.
   */
  async load(): Promise<{ offline: { seconds: number; earned: Decimal }; isNew: boolean }> {
    const raw = await this.store.get(SAVE_KEY)
    const loaded = raw === null ? null : deserialize(raw)
    if (raw !== null && loaded === null) await this.store.set(CORRUPT_KEY, raw)
    if (!loaded || (beforeFirstSale(loaded) && loaded.shopName === '')) {
      this.state = createInitialState(this.now(), randomSeed())
      // The fresh game does not descend from any cloud save.
      await this.clearCloudBase()
      return { offline: { seconds: 0, earned: D(0) }, isNew: true }
    }
    this.state = loaded
    return { offline: applyOffline(this.state, this.now()), isNew: false }
  }

  /** Erases all progress: a brand-new game replaces the save immediately; the old one is kept under REPLACED_KEY. */
  async reset(): Promise<void> {
    await this.backupReplaced(this.serialized())
    this.state = createInitialState(this.now(), randomSeed())
    this.accumulator = 0
    this.sinceSave = 0
    // The fresh game no longer descends from the cloud save, so it must not be pushed over it unasked.
    // Cleared before saving, so the base is never left behind a saved fresh game.
    await this.clearCloudBase()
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

  /** The current state as a save string, without touching `lastSavedAt` (for uploads). */
  serialized(): string {
    return serialize(this.state)
  }

  /** Keeps `raw` as the replaced save (used when the player keeps local over cloud). */
  async backupReplaced(raw: string): Promise<void> {
    await this.store.set(REPLACED_KEY, raw)
  }

  /**
   * Swaps in another save (e.g. from the cloud), keeping the current one under REPLACED_KEY.
   * Returns false and changes nothing when `raw` is invalid. Time away since the other save
   * is credited silently into the new state.
   */
  async replaceState(raw: string): Promise<boolean> {
    const next = deserialize(raw)
    if (!next) return false
    // The old base describes the save being replaced; the caller records a new one once this succeeds.
    await this.clearCloudBase()
    await this.backupReplaced(this.serialized())
    this.state = next
    this.accumulator = 0
    this.sinceSave = 0
    applyOffline(this.state, this.now())
    await this.save()
    return true
  }

  /** The synced base, or null when there is none or it is unreadable. */
  async readCloudBase(): Promise<CloudBase | null> {
    try {
      const raw = await this.store.get(CLOUD_BASE_KEY)
      const b = raw === null ? null : (JSON.parse(raw) as Partial<CloudBase> | null)
      return b && typeof b.uid === 'string' && typeof b.sum === 'string' ? { uid: b.uid, sum: b.sum } : null
    } catch {
      return null
    }
  }

  /** Records that `blob` is in `uid`'s cloud doc and the local save descends from it. Best effort. */
  async writeCloudBase(uid: string, blob: string): Promise<void> {
    try {
      await this.store.set(CLOUD_BASE_KEY, JSON.stringify({ uid, sum: checksum(blob) }))
    } catch {
      // Without a base the next launch falls back to asking, which loses nothing.
    }
  }

  /** Erases everything on this device: a fresh game, no synced base, and no backup of the old save. */
  async eraseAll(): Promise<void> {
    await this.reset()
    // KeyValueStore has no remove; an empty string holds no save.
    await this.store.set(REPLACED_KEY, '')
  }

  /** Forgets the synced base, so the next reconcile cannot treat the local save as descending. Best effort. */
  async clearCloudBase(): Promise<void> {
    try {
      // KeyValueStore has no remove; readCloudBase reads 'null' as no base.
      await this.store.set(CLOUD_BASE_KEY, 'null')
    } catch {
      // Ignored: a failed clear only matters together with other failures, and the
      // fresh-local check in reconcile still keeps an empty game from being pushed.
    }
  }

  dispatch<T>(fn: (s: GameState) => T): T {
    return fn(this.state)
  }
}
