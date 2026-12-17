import { INGREDIENT } from '../art/farm'
import type { IngredientId } from '../core/types'
import { type I18nKey, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { harvestPrompt } from './store'

/** Asks before a harvest whose shelf is full throws the crop away. */
export function HarvestModal() {
  const { item: prompt, leaving } = usePresence(harvestPrompt.value)
  if (!prompt) return null
  const close = () => (harvestPrompt.value = null)
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="panel modal" role="alertdialog" aria-labelledby="harvest-title" aria-describedby="harvest-body">
        <h2 id="harvest-title" class="panel-title">{t('harvestFullTitle')}</h2>
        <div class="panel-body">
          <div id="harvest-body">
            <p>
              <b>{t('harvestFullAsk')}</b>
            </p>
            <ul class="harvest-lost">
              {(Object.entries(prompt.lost) as [IngredientId, number][]).map(([id, n]) => (
                <li key={id}>
                  <PixelIcon sprite={INGREDIENT[id]} scale={2} />
                  {t(`ing_${id}` as I18nKey)} <b>−{n}</b>
                </li>
              ))}
            </ul>
            <p>{t('harvestFullHint')}</p>
          </div>
          <div class="actions">
            <button class="btn" onClick={close}>{t('cancel')}</button>
            <button
              class="btn buy"
              disabled={leaving}
              onClick={() => {
                close()
                prompt.run()
              }}
            >
              <span class="btn-verb">{t('harvestFullGo')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
