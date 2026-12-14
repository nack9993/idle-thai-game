import { formatCash } from './format'
import { t } from './i18n'
import { offlineReward } from './store'

export function OfflineModal() {
  const reward = offlineReward.value
  if (!reward) return null
  return (
    <div class="modal-backdrop">
      <div class="modal">
        <h2>{t('offlineTitle')}</h2>
        <p>{t('offlineBody')}</p>
        <p class="big">{formatCash(reward)}</p>
        <button class="primary" onClick={() => (offlineReward.value = null)}>{t('collect')}</button>
      </div>
    </div>
  )
}
