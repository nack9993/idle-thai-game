import { hasPerk } from '../core/perks'
import type { GameState } from '../core/types'
import type { KeyValueStore } from '../platform/storage'

export const STARTER_OFFER_KEY = 'sfi.starterOffer'
/** Play time after which the starter pack is offered, if the player has not moved before that. */
export const OFFER_PLAY_SEC = 30 * 60
/** Play time is written this often, so a restart loses at most this much. */
const WRITE_EVERY_SEC = 30
const SHOWN = 'shown'

/**
 * Offers the starter pack once per device: after the first move or 30 minutes of play,
 * whichever is first, and only at a moment when nothing else is on screen.
 */
export function createStarterOffer(deps: { state: () => GameState; store: KeyValueStore }) {
  let played = 0
  let written = 0
  let shown = false
  return {
    async load(): Promise<void> {
      const raw = await deps.store.get(STARTER_OFFER_KEY)
      shown = raw === SHOWN
      const n = Number(raw)
      played = written = Number.isFinite(n) && n > 0 ? n : 0
    },
    /** Call every frame; `clear` = in the shop with no dialog open. True when the offer should open now. */
    tick(dtSec: number, clear: boolean): boolean {
      if (shown || !clear) return false
      const s = deps.state()
      if (hasPerk(s, 'starter')) return false
      played += dtSec
      if (s.locationIndex === 0 && played < OFFER_PLAY_SEC) {
        if (played - written >= WRITE_EVERY_SEC) {
          written = played
          void deps.store.set(STARTER_OFFER_KEY, String(Math.floor(played)))
        }
        return false
      }
      shown = true
      void deps.store.set(STARTER_OFFER_KEY, SHOWN)
      return true
    },
  }
}
