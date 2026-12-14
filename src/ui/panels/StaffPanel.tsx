import { canAfford, hireChef, hireManager, hireWaiter } from '../../core/actions'
import { MANAGER_COST, STATIONS, WAITER_COST } from '../../core/data'
import { D } from '../../core/decimal'
import type { GameState } from '../../core/types'
import { formatCash } from '../format'
import { t } from '../i18n'
import { act, controller, version } from '../store'

function HireRow(props: { emoji: string; title: string; desc: string; cost: number; hired: boolean; onHire: (s: GameState) => boolean }) {
  const s = controller().state
  return (
    <li class="row">
      <span class="emoji">{props.emoji}</span>
      <div class="info">
        <b>{props.title}</b>
        <small>{props.desc}</small>
      </div>
      <button disabled={props.hired || !canAfford(s, D(props.cost))} onClick={() => act(props.onHire)}>
        {props.hired ? t('hired') : (<>{t('hire')}<br />{formatCash(D(props.cost))}</>)}
      </button>
    </li>
  )
}

export function StaffPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      <HireRow emoji="🧑‍🍽️" title={t('waiter')} desc={t('waiterDesc')} cost={WAITER_COST} hired={s.hasWaiter} onHire={hireWaiter} />
      <HireRow emoji="🧑‍💼" title={t('manager')} desc={t('managerDesc')} cost={MANAGER_COST} hired={s.hasManager} onHire={hireManager} />
      {STATIONS.filter((d) => s.stations[d.id].level > 0).map((def) => (
        <HireRow
          key={def.id}
          emoji="👩‍🍳"
          title={`${t('chefFor')} ${def.nameTh}`}
          desc={t('chefDesc')}
          cost={def.chefCost}
          hired={s.stations[def.id].hasChef}
          onHire={(x) => hireChef(x, def.id)}
        />
      ))}
    </ul>
  )
}
