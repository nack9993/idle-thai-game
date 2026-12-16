import { adsLeft, hasPerk, recordAd } from '../core/perks'
import type { GameState } from '../core/types'

/** Where a rewarded ad is offered; reported to analytics. */
export type Placement = 'visitor' | 'offline_x2'

/**
 * How an ad request ended: watched to the end, closed early, or never shown (no fill, no
 * connection, no consent, or the daily cap).
 */
export type AdOutcome = 'earned' | 'skipped' | 'unavailable'

export interface RewardGateDeps {
  state: () => GameState
  now: () => number
  /** Plays a rewarded ad. */
  showAd: (placement: Placement) => Promise<AdOutcome>
  /** After every ad request that got as far as the ad network. */
  onResult?: (placement: Placement, outcome: AdOutcome) => void
}

/**
 * Decides whether a reward is earned: free with VIP, otherwise a watched rewarded ad within
 * the daily cap. One ad at a time: a request while another is playing is refused.
 */
export function createRewardGate(deps: RewardGateDeps) {
  let playing = false
  const free = () => hasPerk(deps.state(), 'vip')
  return {
    /** True when the reward needs no ad. */
    free,
    /** An ad is loading or on screen. */
    playing: () => playing,
    /** True when a request could succeed now. */
    available: () => free() || adsLeft(deps.state(), deps.now()) > 0,
    async request(placement: Placement): Promise<AdOutcome> {
      if (free()) return 'earned'
      if (playing || adsLeft(deps.state(), deps.now()) === 0) return 'unavailable'
      playing = true
      let outcome: AdOutcome = 'unavailable'
      try {
        outcome = await deps.showAd(placement)
      } catch {
        outcome = 'unavailable'
      } finally {
        playing = false
      }
      if (outcome === 'earned') recordAd(deps.state(), deps.now())
      deps.onResult?.(placement, outcome)
      return outcome
    },
  }
}

export type RewardGate = ReturnType<typeof createRewardGate>
