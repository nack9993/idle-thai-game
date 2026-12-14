import { VISITOR_PROPS } from '../art/characters'
import { boostCashAmount, claimVisitor, dismissVisitor } from '../core/boosts'
import { requestReward } from '../platform/rewards'
import { visitorLook } from '../render/visitorLook'
import { formatCash } from './format'
import { t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { act, actCue, controller, version, visitorPrompt } from './store'

/** A visitor's offer: claim their boost (later behind a rewarded ad) or send them off. */
export function VisitorModal() {
  void version.value
  const s = controller().state
  const visitor = visitorPrompt.value ? s.visitor : null
  // Snapshot while open, so the closing dialog keeps its text after the visitor is gone.
  const { item: view, leaving } = usePresence(
    visitor ? { boost: visitor.boost, cash: visitor.boost === 'cash' ? boostCashAmount(s) : null } : null,
  )
  if (!view) return null
  const close = () => (visitorPrompt.value = false)
  const dismiss = () => {
    act(dismissVisitor)
    close()
  }
  const claim = async () => {
    // Watching the ad may take a while; the visitor waits (engaged) until we come back.
    const ok = await requestReward()
    if (ok && actCue('boost', (x) => claimVisitor(x).length > 0)) void controller().save()
    close()
  }
  const prop = VISITOR_PROPS[visitorLook(view.boost).prop]
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && dismiss()}>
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
            <button class="btn" onClick={dismiss}>{t('noThanks')}</button>
            <button class="btn buy" onClick={() => void claim()}>
              <span class="btn-verb">{t('claim')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
