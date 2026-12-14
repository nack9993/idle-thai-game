import { buyUpgrade, canAfford } from '../../core/actions'
import { UPGRADES } from '../../core/data'
import { upgradeCost } from '../../core/economy'
import type { UpgradeId } from '../../core/types'
import { formatCash } from '../format'
import { type I18nKey, t } from '../i18n'
import { act, controller, version } from '../store'

const META: Record<UpgradeId, { emoji: string; title: I18nKey; desc: I18nKey }> = {
  seats: { emoji: '🪑', title: 'seats', desc: 'seatsDesc' },
  promo: { emoji: '📣', title: 'promo', desc: 'promoDesc' },
  tips: { emoji: '💁', title: 'tips', desc: 'tipsDesc' },
}

export function UpgradesPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      {(Object.keys(UPGRADES) as UpgradeId[]).map((id) => {
        const lvl = s.upgrades[id]
        const maxed = lvl >= UPGRADES[id].maxLevel
        const cost = upgradeCost(id, lvl)
        return (
          <li class="row" key={id}>
            <span class="emoji">{META[id].emoji}</span>
            <div class="info">
              <b>{t(META[id].title)} · {lvl}/{UPGRADES[id].maxLevel}</b>
              <small>{t(META[id].desc)}</small>
            </div>
            <button disabled={maxed || !canAfford(s, cost)} onClick={() => act((x) => buyUpgrade(x, id))}>
              {maxed ? t('maxed') : formatCash(cost)}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
