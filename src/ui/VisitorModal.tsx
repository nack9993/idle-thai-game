import { VISITOR_PROPS } from '../art/characters'
import { createVisitorClaim } from '../app/visitorClaim'
import { boostCashAmount } from '../core/boosts'
import { visitorLook } from '../render/visitorLook'
import { AdNote } from './AdNote'
import { formatCash } from './format'
import { t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { feedback } from '../app/feedback'
import { bump, controller, rewards, version, visitorPrompt } from './store'

/** One flow for the app: its pending guard must outlive re-renders. */
const flow = createVisitorClaim({
  state: () => controller().state,
  requestReward: () => rewards.request('visitor'),
  onClaimed: () => {
    feedback.emit('boost')
    void controller().save()
  },
  close: () => {
    visitorPrompt.value = false
    bump()
  },
})

/** A visitor's offer: watch an ad for their boost (free with VIP) or send them off. */
export function VisitorModal() {
  void version.value
  const s = controller().state
  const visitor = visitorPrompt.value ? s.visitor : null
  // Snapshot while open, so the closing dialog keeps its text after the visitor is gone.
  const { item: view, leaving } = usePresence(
    visitor ? { boost: visitor.boost, cash: visitor.boost === 'cash' ? boostCashAmount(s) : null } : null,
  )
  if (!view) return null
  const prop = VISITOR_PROPS[visitorLook(view.boost).prop]
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => !leaving && e.target === e.currentTarget && flow.dismiss()}>
      <div class="panel modal" role="dialog" aria-labelledby="visitor-title">
        <h2 id="visitor-title" class="panel-title">{t(`visitor_${view.boost}`)}</h2>
        <div class="panel-body">
          <p class="big visitor-prop">
            <span class="slot"><PixelIcon sprite={prop} scale={6} /></span>
          </p>
          <p>{t(`visitorLine_${view.boost}`)}</p>
          <p class="unlock-profit">
            {t(`boostEffect_${view.boost}`)}
            {view.cash && ` ${formatCash(view.cash)}`}
          </p>
          <div class="actions">
            <button class="btn" disabled={leaving || flow.pending()} onClick={() => flow.dismiss()}>{t('noThanks')}</button>
            <button
              class="btn buy"
              disabled={leaving || flow.pending() || !rewards.available()}
              onClick={() => {
                const done = flow.claim()
                bump()
                void done.then(bump)
              }}
            >
              <span class="btn-verb">{t(flow.pending() ? 'adLoading' : rewards.free() ? 'claim' : 'claimAd')}</span>
            </button>
          </div>
          <AdNote failed={flow.unavailable()} />
        </div>
      </div>
    </div>
  )
}
