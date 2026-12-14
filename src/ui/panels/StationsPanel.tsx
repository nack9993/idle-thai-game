import { buyStationLevel, canAfford } from '../../core/actions'
import { STATIONS } from '../../core/data'
import { globalMultiplier, levelCost, profitPerDish } from '../../core/economy'
import { formatCash } from '../format'
import { t } from '../i18n'
import { act, controller, version } from '../store'

export function StationsPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      {STATIONS.map((def) => {
        const st = s.stations[def.id]
        const cost = levelCost(def, st.level)
        const locked = st.level === 0
        return (
          <li class="row" key={def.id}>
            <span class="emoji">{def.emoji}</span>
            <div class="info">
              <b>{def.nameTh}</b>
              <small>
                {locked ? '—' : `Lv ${st.level} · ${formatCash(profitPerDish(def, st.level).mul(globalMultiplier(s)))} ${t('perDish')}`}
              </small>
            </div>
            <button disabled={!canAfford(s, cost)} onClick={() => act((x) => buyStationLevel(x, def.id))}>
              {locked ? t('unlock') : t('levelUp')}
              <br />
              {formatCash(cost)}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
