import { Capacitor } from '@capacitor/core'
import type { AdOutcome, Placement } from '../app/rewardGate'
import { createAdMobAds } from './ads'
import { suspendAudio, unlockAudio } from './sound'

/** Our rewarded ad unit. Its app id is GADApplicationIdentifier in ios/App/App/Info.plist. */
const LIVE_REWARDED_IOS = 'ca-app-pub-1805236349892946/8678112819'
/** Google's public test unit: it earns nothing and is safe to tap. */
const TEST_REWARDED_IOS = 'ca-app-pub-3940256099942544/1712485313'

/**
 * Real ads only in a build made for release (`npm run ios:release`). Watching or tapping our own
 * real ads can get the AdMob account banned, so every other build shows test ads.
 */
const LIVE_ADS = import.meta.env.VITE_LIVE_ADS === '1'

function whenVisible(): Promise<void> {
  if (!document.hidden) return Promise.resolve()
  return new Promise((resolve) => {
    const check = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', check)
      resolve()
    }
    document.addEventListener('visibilitychange', check)
  })
}

/** AdMob on iOS; null elsewhere. */
export const ads =
  Capacitor.getPlatform() === 'ios'
    ? createAdMobAds({
        load: () => import('@capacitor-community/admob'),
        adId: LIVE_ADS ? LIVE_REWARDED_IOS : TEST_REWARDED_IOS,
        testAds: !LIVE_ADS,
        pauseAudio: suspendAudio,
        resumeAudio: unlockAudio,
        whenBack: whenVisible,
      })
    : null

/** A pretend ad that is always watched: development browser, or a build made with VITE_MOCK_STORE=1. */
const MOCK = import.meta.env.DEV || import.meta.env.VITE_MOCK_STORE === '1'

/** Plays a rewarded ad. Where there is no ad network the answer is 'unavailable', never a free reward. */
export async function showRewardedAd(_placement: Placement): Promise<AdOutcome> {
  if (ads) return ads.show()
  if (!MOCK) return 'unavailable'
  await new Promise((r) => setTimeout(r, 800))
  return 'earned'
}
