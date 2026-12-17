import { Capacitor } from '@capacitor/core'
import type { AdOutcome, Placement } from '../app/rewardGate'
import type { ProductId, ShopOutcome } from '../app/shop'
import type { StepId } from '../app/tutorial'

/** Everything we report. No player names, shop names or account ids. */
export interface AnalyticsEvents {
  /** A tutorial step was completed. */
  tutorial_step: { step: StepId }
  tutorial_done: Record<string, never>
  tutorial_skip: { step: StepId }
  /** A dialog with an ad button opened; with `ad_result` it gives the opt-in rate. */
  ad_offered: { placement: Placement }
  ad_result: { placement: Placement; outcome: AdOutcome }
  iap_view: { source: 'shop' | 'starter_offer' }
  iap_result: { product: ProductId; outcome: ShopOutcome['kind'] }
  /** A letter was opened, or its gifts taken; `mail` is the letter's id. */
  mail_open: { mail: string }
  mail_claim: { mail: string }
  /** The shop moved; `location` is the index it moved to. */
  shop_move: { location: number }
}

export type Track = <K extends keyof AnalyticsEvents>(name: K, params: AnalyticsEvents[K]) => void

/** Fire-and-forget: a failure is dropped, never shown to the player. */
export function createTracker(load: () => Promise<Pick<typeof import('@capacitor-firebase/analytics'), 'FirebaseAnalytics'>>): Track {
  return (name, params) => {
    void load()
      .then(({ FirebaseAnalytics }) => FirebaseAnalytics.logEvent({ name, params }))
      .catch(() => {})
  }
}

/** Firebase Analytics on iOS; elsewhere events only reach the development console. */
export const track: Track =
  Capacitor.getPlatform() === 'ios'
    ? createTracker(() => import('@capacitor-firebase/analytics'))
    : (name, params) => {
        if (import.meta.env.DEV) console.debug('[analytics]', name, params)
      }
