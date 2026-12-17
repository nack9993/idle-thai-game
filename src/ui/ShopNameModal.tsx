import { useEffect, useRef, useState } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { renameShop } from '../core/actions'
import { SHOP_NAME_MAX, shopNameOrDefault } from '../core/shopName'
import { getLang, t } from './i18n'
import { usePresence } from './motion'
import { act, controller, nameDialog, startPlaying } from './store'

/**
 * Names the shop. 'start' opens before a new game's first sale and starts play on
 * confirm; 'rename' is reached from the roof sign or the Home receipt.
 */
export function ShopNameModal() {
  const mode = nameDialog.value
  const { item: shown, leaving } = usePresence(mode)
  const [draft, setDraft] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!mode) return
    setDraft(controller().state.shopName)
    // Only a rename brings the keyboard up: there the player asked to type. In a new game they tap the field if they want to.
    // Wait a frame so the dialog is laid out first.
    const id = mode === 'rename' ? requestAnimationFrame(() => input.current?.focus()) : 0
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && mode === 'rename' && close()
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', onKey)
    }
  }, [mode])

  if (!shown) return null
  const close = () => (nameDialog.value = null)
  const confirm = (e?: Event) => {
    e?.preventDefault()
    if (leaving) return
    act((s) => renameShop(s, draft))
    void controller().save()
    feedback.emit('buy')
    close()
    if (shown === 'start') startPlaying()
  }

  return (
    <div
      class={`modal-backdrop name-backdrop${leaving ? ' leaving' : ''}`}
      onClick={(e) => shown === 'rename' && e.target === e.currentTarget && close()}
    >
      <div class="panel modal" role="dialog" aria-labelledby="name-title">
        <form onSubmit={confirm}>
        <h2 id="name-title" class="panel-title">
          {t('nameTitle')}
        </h2>
        <div class="panel-body">
          <p>{t('nameBody')}</p>
          <input
            ref={input}
            class="name-input"
            type="text"
            value={draft}
            placeholder={shopNameOrDefault('', getLang())}
            maxLength={SHOP_NAME_MAX}
            enterKeyHint="done"
            autocomplete="off"
            aria-label={t('nameTitle')}
            onInput={(e) => setDraft(e.currentTarget.value)}
          />
          <div class="actions">
            {shown === 'rename' && (
              <button type="button" class="btn" onClick={close}>
                <span class="btn-verb">{t('cancel')}</span>
              </button>
            )}
            <button type="submit" class="btn go">
              <span class="btn-verb">{shown === 'start' ? t('start') : t('nameSave')}</span>
            </button>
          </div>
        </div>
        </form>
      </div>
    </div>
  )
}
