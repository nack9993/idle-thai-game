import { useState } from 'preact/hooks'
import type { SaveSummary } from '../app/saveSync'
import { ReceiptPaper } from './Home'
import { getLang, t } from './i18n'
import { usePresence } from './motion'
import { cloudActions, savePick } from './store'

/** When the save was made, as a short local date and time. */
function savedDate(ms: number): string {
  return new Date(ms).toLocaleString(getLang() === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/** One save as a pressable receipt, labelled with where it lives. */
function PickReceipt({ summary, label, recommended, disabled, onPick }: {
  summary: SaveSummary
  label: string
  recommended: boolean
  disabled: boolean
  onPick: () => void
}) {
  return (
    <button class={`home-receipt pick-receipt${recommended ? ' recommended' : ''}`} disabled={disabled} onClick={onPick}>
      <ReceiptPaper
        summary={summary}
        head={
          <>
            <span class="home-receipt-name">{label}</span>
            {recommended && <span class="pick-badge">{t('recommended')}</span>}
            <span class="home-receipt-day pick-date">{savedDate(summary.savedAt)}</span>
          </>
        }
      />
    </button>
  )
}

/** Both this device and the cloud have progress: the player must keep one. There is no close button. */
export function SavePickModal() {
  const { item: pick, leaving } = usePresence(savePick.value)
  const [busy, setBusy] = useState(false)
  if (!pick) return null
  const choose = async (which: 'local' | 'cloud') => {
    const actions = cloudActions.value
    if (!actions || busy) return
    setBusy(true)
    try {
      await actions.pick(which)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div class={`modal-backdrop pick-backdrop${leaving ? ' leaving' : ''}`}>
      <div class="panel modal pick" role="alertdialog" aria-modal="true" aria-labelledby="pick-title">
        <h2 id="pick-title" class="panel-title">{t('pickSave')}</h2>
        <div class="panel-body pick-list">
          <PickReceipt
            summary={pick.local}
            label={t('thisDevice')}
            recommended={pick.recommend === 'local'}
            disabled={busy || leaving}
            onPick={() => void choose('local')}
          />
          <PickReceipt
            summary={pick.cloud}
            label={t('cloud')}
            recommended={pick.recommend === 'cloud'}
            disabled={busy || leaving}
            onPick={() => void choose('cloud')}
          />
        </div>
      </div>
    </div>
  )
}
