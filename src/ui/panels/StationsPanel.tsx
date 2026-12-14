import { buyStationLevel, canAfford } from '../../core/actions'
import { DISH } from '../../art/pixels'
import { dishFor, STATIONS } from '../../core/data'
import { globalMultiplier, levelCost, profitPerDish } from '../../core/economy'
import { formatCash } from '../format'
import { t } from '../i18n'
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
            <span class={`slot${locked ? ' locked' : ''}`}><PixelIcon sprite={DISH[dish.id]} scale={3} /></span>
            <div class="info">
              <b>{dish.nameTh}</b>
              <small>
                {locked ? '—' : `Lv ${st.level} · ${formatCash(profitPerDish(def, st.level).mul(globalMultiplier(s)))} ${t('perDish')}`}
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
