import { claimVisitor, dismissVisitor, releaseVisitor } from '../core/boosts'
import type { GameState } from '../core/types'

export interface VisitorClaimDeps {
  state: () => GameState
  /** The reward gate (later a rewarded ad); true when the player earned the boost. */
  requestReward: () => Promise<boolean>
  /** After a successful claim: cue, save, re-render. */
  onClaimed: () => void
  close: () => void
}

/**
 * What the visitor modal's buttons do. While the reward is pending every input is ignored,
 * so one tap never plays two ads or dismisses a visitor the player is already watching an ad for.
 * Whatever goes wrong, a visitor that was not claimed is released so they can walk off.
 */
export function createVisitorClaim(deps: VisitorClaimDeps) {
  let pending = false
  return {
    pending: () => pending,
    async claim(): Promise<void> {
      if (pending) return
      pending = true
      let ok = false
      try {
        ok = await deps.requestReward()
      } catch {
        ok = false
      } finally {
        pending = false
      }
      const s = deps.state()
      if (ok && claimVisitor(s).length > 0) deps.onClaimed()
      else releaseVisitor(s)
      deps.close()
    },
    dismiss(): void {
      if (pending) return
      dismissVisitor(deps.state())
      deps.close()
    },
  }
}
