/**
 * Asks for whatever unlocks a reward. For now every reward is free, so this always says yes.
 * AdMob rewarded ads plug in here: show the ad, resolve true only if it was watched to the end.
 * Game code awaits this and never knows whether an ad played.
 */
export function requestReward(): Promise<boolean> {
  return Promise.resolve(true)
}
