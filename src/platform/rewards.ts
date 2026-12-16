import type { Placement } from '../app/rewardGate'

/**
 * Plays a rewarded ad and resolves true only if it was watched to the end.
 * For now there is no ad network, so it always says yes. AdMob plugs in here
 * (native build); the web build keeps this mock.
 */
export function showRewardedAd(_placement: Placement): Promise<boolean> {
  return Promise.resolve(true)
}
