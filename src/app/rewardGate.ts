import { adsLeft, hasPerk, recordAd } from '../core/perks'
import type { GameState } from '../core/types'

/** Where a rewarded ad is offered; reported to analytics. */
export type Placement = 'visitor' | 'offline_x2'

export interface RewardGateDeps {
  state: () => GameState
  now: () => number
  /** Plays a rewarded ad; true only if it was watched to the end. */
  showAd: (placement: Placement) => Promise<boolean>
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
    /** True when a request could succeed now. */
    available: () => free() || adsLeft(deps.state(), deps.now()) > 0,
    async request(placement: Placement): Promise<boolean> {
      if (free()) return true
      if (playing || adsLeft(deps.state(), deps.now()) === 0) return false
      playing = true
      let ok = false
      try {
        ok = await deps.showAd(placement)
      } catch {
        ok = false
      } finally {
        playing = false
      }
      if (ok) recordAd(deps.state(), deps.now())
      return ok
    },
  }
}

export type RewardGate = ReturnType<typeof createRewardGate>
