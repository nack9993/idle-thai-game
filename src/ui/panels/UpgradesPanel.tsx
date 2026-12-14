import { ICON, type Sprite } from '../../art/pixels'
import { buyUpgrade, canAfford } from '../../core/actions'
import { UPGRADES } from '../../core/data'
import { upgradeCost } from '../../core/economy'
import type { UpgradeId } from '../../core/types'
import { formatCash } from '../format'
import { type I18nKey, t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { act, controller, version } from '../store'

const META: Record<UpgradeId, { icon: Sprite; title: I18nKey; desc: I18nKey }> = {
  seats: { icon: ICON.stool, title: 'seats', desc: 'seatsDesc' },
  promo: { icon: ICON.megaphone, title: 'promo', desc: 'promoDesc' },
  tips: { icon: ICON.heart, title: 'tips', desc: 'tipsDesc' },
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
            <span class="slot"><PixelIcon sprite={META[id].icon} scale={3} /></span>
            <div class="info">
              <b>{t(META[id].title)} · {lvl}/{UPGRADES[id].maxLevel}</b>
              <small>{t(META[id].desc)}</small>
            </div>
            <button class="btn buy" disabled={maxed || !canAfford(s, cost)} onClick={() => act((x) => buyUpgrade(x, id))}>
              {maxed ? <span class="btn-verb">{t('maxed')}</span> : <span class="btn-price">{formatCash(cost)}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
