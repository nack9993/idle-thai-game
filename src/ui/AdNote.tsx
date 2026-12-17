import { t } from './i18n'
import { rewards } from './store'

/** Why the ad button did nothing or is greyed out: today's cap is used up, or no ad was found. */
export function AdNote({ failed }: { failed: boolean }) {
  const text = !rewards.available() ? t('adCapped') : failed ? t('adUnavailable') : null
  return text && <p class="ad-note" role="status">{text}</p>
}
