import { ICON, type Sprite } from '../../art/pixels'
import { canAfford, hireChef, hireManager, hireWaiter } from '../../core/actions'
import { dishFor, MANAGER_COST, STATIONS, WAITER_COST } from '../../core/data'
import { D } from '../../core/decimal'
import { hasPerk } from '../../core/perks'
import type { GameState } from '../../core/types'
import { formatCash } from '../format'
import { nameOf, t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { actCue, controller, version } from '../store'

function HireRow(props: { tut?: string; icon: Sprite; title: string; desc: string; cost: number; hired: boolean; onHire: (s: GameState) => boolean }) {
  const s = controller().state
  return (
    <li class="row">
      <span class="slot"><PixelIcon sprite={props.icon} scale={3} /></span>
      <div class="info">
        <b>{props.title}</b>
        <small>{props.desc}</small>
      </div>
      <button class="btn buy" data-tut={props.tut} disabled={props.hired || !canAfford(s, D(props.cost))} onClick={() => actCue('buy', props.onHire)}>
        {props.hired ? (
          <span class="btn-verb">{t('hired')}</span>
        ) : (
          <>
            <span class="btn-verb">{t('hire')}</span>
            <span class="btn-price">{formatCash(D(props.cost))}</span>
          </>
        )}
      </button>
    </li>
  )
}

export function StaffPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      <HireRow icon={ICON.waiter} title={t('waiter')} desc={t('waiterDesc')} cost={WAITER_COST} hired={s.hasWaiter} onHire={hireWaiter} />
      <HireRow icon={ICON.manager} title={t('manager')} desc={t(hasPerk(s, 'starter') ? 'managerDescStarter' : 'managerDesc')} cost={MANAGER_COST} hired={s.hasManager} onHire={hireManager} />
      {STATIONS.filter((d) => s.stations[d.id].level > 0).map((def) => (
        <HireRow
          key={def.id}
          tut={`hire-chef-${def.id}`}
          icon={ICON.chef}
          title={t('chefFor').replace('{dish}', nameOf(dishFor(s.locationIndex, def.id)))}
          desc={t('chefDesc')}
          cost={def.chefCost}
          hired={s.stations[def.id].hasChef}
          onHire={(x) => hireChef(x, def.id)}
        />
      ))}
    </ul>
  )
}
