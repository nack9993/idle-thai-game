import { useState } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { COIN } from '../art/pixels'
import { claimOfflineBonus } from '../core/actions'
import { AdNote } from './AdNote'
import { formatCash } from './format'
import { t } from './i18n'
import { PixelIcon } from './PixelIcon'
import { usePresence } from './motion'
import { act, controller, offlineReward, rewards } from './store'

export function OfflineModal() {
  const { item: reward, leaving } = usePresence(offlineReward.value)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!reward) return null
  const close = () => {
    feedback.emit('coins')
    setFailed(false)
    offlineReward.value = null
  }
  const double = async () => {
    if (pending) return
    setPending(true)
    setFailed(false)
    const outcome = await rewards.request('offline_x2')
    setPending(false)
    // No ad to show: stay open, so the player can try again or just collect.
    if (outcome === 'unavailable') {
      setFailed(true)
      return
    }
    if (outcome === 'earned') {
      act((s) => claimOfflineBonus(s, reward))
      void controller().save()
    }
    close()
  }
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
            <button class="btn" disabled={leaving || pending} onClick={close}>{t('collect')}</button>
            <button class="btn go" disabled={leaving || pending || !rewards.available()} onClick={() => void double()}>
              {t(pending ? 'adLoading' : rewards.free() ? 'collectDoubleVip' : 'collectDouble')}
            </button>
          </div>
          <AdNote failed={failed} />
        </div>
      </div>
    </div>
  )
}
