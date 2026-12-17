import { DISH } from '../art/pixels'
import { buyStationLevel, canAfford } from '../core/actions'
import { dishFor, STATION_BY_ID } from '../core/data'
import { globalMultiplier, levelCost, profitPerDish } from '../core/economy'
import { formatCash } from './format'
import { nameOf, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { actCue, controller, unlockPrompt, version } from './store'

/** Confirms opening a locked station tapped on the cart. */
export function UnlockModal() {
  void version.value
  const s = controller().state
  const id = unlockPrompt.value
  // Snapshot while open, so the closing dialog doesn't flip to level-1 numbers.
  const { item: view, leaving } = usePresence(
    id
      ? {
          def: STATION_BY_ID[id],
          dish: dishFor(s.locationIndex, id),
          cost: levelCost(STATION_BY_ID[id], 0),
          profit: profitPerDish(STATION_BY_ID[id], 1).mul(globalMultiplier(s)),
        }
      : null,
  )
  if (!view) return null
  const affordable = canAfford(s, view.cost)
  const close = () => (unlockPrompt.value = null)
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="panel modal" role="dialog" aria-labelledby="unlock-title">
        <h2 id="unlock-title" class="panel-title">
          {t('unlock')} {nameOf(view.dish)}
        </h2>
        <div class="panel-body">
          <p class="big unlock-dish">
            <span class="slot"><PixelIcon sprite={DISH[view.dish.id]} scale={2} /></span>
          </p>
          <p>
            <b>{t('unlockAsk')}</b>
            <br />
            {t('unlockBody')}
          </p>
          <p class="unlock-profit">
            {formatCash(view.profit)} {t('perDish')}
          </p>
          <div class="actions">
            <button class="btn" onClick={close}>{t('cancel')}</button>
            <button
              class="btn buy"
              data-tut="unlock-buy"
              disabled={!affordable}
              onClick={() => {
                if (actCue('unlock', (x) => buyStationLevel(x, view.def.id))) {
                  close()
                  void controller().save()
                }
              }}
            >
              <span class="btn-verb">{affordable ? t('unlock') : t('needMore')}</span>
              <span class="btn-price">{formatCash(affordable ? view.cost : view.cost.sub(s.cash))}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
