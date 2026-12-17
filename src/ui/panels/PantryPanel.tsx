import { INGREDIENT } from '../../art/farm'
import { DISH } from '../../art/pixels'
import { sellIngredient } from '../../core/actions'
import { dishFor } from '../../core/data'
import { dishesUsing, isInDemand, pantryCap, sellPrice, shownIngredients } from '../../core/farm'
import type { IngredientId } from '../../core/types'
import { formatCashFine } from '../format'
import { type I18nKey, nameOf, t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { actCue, controller, version } from '../store'

/** Selling from the pantry is kept for a later feature: new players took the button for something they had to press. */
const SELL_SHOWN: boolean = false
/** Units one tap of the sell button sells. */
const SELL_STEP = 10

const ingName = (id: IngredientId) => t(`ing_${id}` as I18nKey)

/** The pantry: stock per ingredient, and the open dishes that use it. */
export function PantryPanel() {
  void version.value
  const s = controller().state
  const cap = pantryCap(s)
  return (
    <>
      <p class="pantry-note">{t('pantryCapNote').replace('{n}', String(cap))}</p>
      <ul class="list">
        {shownIngredients(s).map((id) => {
          const n = s.pantry[id]
          const uses = dishesUsing(s, id)
          const state = n === 0 && isInDemand(s, id) ? ' short' : n >= cap ? ' full' : ''
          const k = Math.min(SELL_STEP, n) || SELL_STEP
          return (
            <li class={`row stock${state}`} key={id}>
              <span class="slot"><PixelIcon sprite={INGREDIENT[id]} scale={2} /></span>
              <div class="info">
                <span class="stock-head">
                  <b>{ingName(id)}</b>
                  <span class="stock-n" data-tut={`stock-${id}`}>
                    {n}
                    <span class="stock-cap">/{cap}</span>
                  </span>
                </span>
                <span class="meter" aria-hidden="true">
                  <i style={{ width: `${Math.min(100, (n / cap) * 100)}%` }} />
                </span>
                <small class="stock-uses">
                  {uses.length === 0
                    ? t('noDishUses')
                    : [
                        t('usedIn'),
                        ...uses.map(({ def, units }) => {
                          const dish = dishFor(s.locationIndex, def.id)
                          return (
                            <span class="recipe-item" key={def.id} aria-label={`${nameOf(dish)} ×${units}`}>
                              <PixelIcon sprite={DISH[dish.id]} scale={0.75} />×{units}
                            </span>
                          )
                        }),
                      ]}
                </small>
              </div>
              {SELL_SHOWN && <button
                class="btn buy"
                disabled={n === 0}
                aria-label={`${t('sell')} ${ingName(id)} ${k}`}
                onClick={() => actCue('coins', (x) => sellIngredient(x, id, SELL_STEP) !== null)}
              >
                <span class="btn-verb">{t('sell')} {k}</span>
                <span class="btn-price">{formatCashFine(sellPrice(s, id, k))}</span>
              </button>}
            </li>
          )
        })}
      </ul>
    </>
  )
}
