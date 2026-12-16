import { claimVisitor, dismissVisitor, releaseVisitor } from '../core/boosts'
import type { GameState } from '../core/types'
import type { AdOutcome } from './rewardGate'

export interface VisitorClaimDeps {
  state: () => GameState
  /** The reward gate: a rewarded ad, or nothing at all with VIP. */
  requestReward: () => Promise<AdOutcome>
  /** After a successful claim: cue, save, re-render. */
  onClaimed: () => void
  close: () => void
}

/**
 * What the visitor modal's buttons do. While the reward is pending every input is ignored,
 * so one tap never plays two ads or dismisses a visitor the player is already watching an ad for.
 * Without an ad to show the offer stays open, to try again or turn down. Otherwise a visitor
 * that was not claimed is released so they can walk off.
 */
export function createVisitorClaim(deps: VisitorClaimDeps) {
  let pending = false
  let unavailable = false
  return {
    pending: () => pending,
    /** The last try found no ad. */
    unavailable: () => unavailable,
    async claim(): Promise<void> {
      if (pending) return
      pending = true
      unavailable = false
      let outcome: AdOutcome = 'skipped'
      try {
        outcome = await deps.requestReward()
      } catch {
        outcome = 'skipped'
      } finally {
        pending = false
      }
      if (outcome === 'unavailable') {
        unavailable = true
        return
      }
      const s = deps.state()
      if (outcome === 'earned' && claimVisitor(s).length > 0) deps.onClaimed()
      else releaseVisitor(s)
      deps.close()
    },
    dismiss(): void {
      if (pending) return
      unavailable = false
      dismissVisitor(deps.state())
      deps.close()
    },
  }
}
