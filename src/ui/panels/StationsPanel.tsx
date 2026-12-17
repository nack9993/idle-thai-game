import { buyStationLevel, canAfford } from '../../core/actions'
import { INGREDIENT } from '../../art/farm'
import { DISH } from '../../art/pixels'
import { dishFor, STATIONS } from '../../core/data'
import { recipeFor } from '../../core/farm'
import type { IngredientId } from '../../core/types'
import { globalMultiplier, levelCost, profitPerDish } from '../../core/economy'
import { formatCash } from '../format'
import { type I18nKey, nameOf, t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { actCue, controller, version } from '../store'

export function StationsPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      {STATIONS.map((def) => {
        const st = s.stations[def.id]
        const cost = levelCost(def, st.level)
        const locked = st.level === 0
        const dish = dishFor(s.locationIndex, def.id)
        return (
          <li class="row" key={def.id}>
            <span class={`slot${locked ? ' locked' : ''}`}><PixelIcon sprite={DISH[dish.id]} scale={1.5} /></span>
            <div class="info">
              <b>{nameOf(dish)}</b>
              <small>
                {locked ? '—' : `Lv ${st.level} · ${formatCash(profitPerDish(def, st.level).mul(globalMultiplier(s)))} ${t('perDish')}`}
                {(Object.entries(recipeFor(s, def.id)) as [IngredientId, number][]).map(([id, need]) => {
                  const short = s.pantry[id] < need
                  const name = t(`ing_${id}` as I18nKey)
                  return (
                    <span class={`recipe-item${short ? ' short' : ''}`} key={id} title={short ? t('market') : name} aria-label={`${name} ${s.pantry[id]}/${need}`}>
                      <PixelIcon sprite={INGREDIENT[id]} scale={1.5} />
                      {s.pantry[id]}
                    </span>
                  )
                })}
              </small>
            </div>
            <button class="btn buy" data-tut={`buy-${def.id}`} disabled={!canAfford(s, cost)} onClick={() => actCue('buy', (x) => buyStationLevel(x, def.id))}>
              <span class="btn-verb">{locked ? t('unlock') : t('levelUp')}</span>
              <span class="btn-price">{formatCash(cost)}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
