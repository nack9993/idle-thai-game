import { feedback } from '../app/feedback'
import { COIN } from '../art/pixels'
import { formatCash } from './format'
import { t } from './i18n'
import { PixelIcon } from './PixelIcon'
import { usePresence } from './motion'
import { offlineReward } from './store'

export function OfflineModal() {
  const { item: reward, leaving } = usePresence(offlineReward.value)
  if (!reward) return null
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`}>
      <div class="panel modal" role="dialog" aria-labelledby="offline-title">
        <h2 id="offline-title" class="panel-title">{t('offlineTitle')}</h2>
        <div class="panel-body">
          <p>{t('offlineBody')}</p>
          <p class="big">
            <PixelIcon sprite={COIN} scale={4} /> {formatCash(reward)}
          </p>
          <div class="actions">
            <button class="btn go" onClick={() => {
              feedback.emit('coins')
              offlineReward.value = null
            }}>{t('collect')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
