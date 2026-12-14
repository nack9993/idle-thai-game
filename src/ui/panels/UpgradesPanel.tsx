import { DECOR, type DecorSpriteId } from '../../art/decor'
import { buyUpgrade, canAfford } from '../../core/actions'
import { BASE_PATIENCE_SEC, BASE_SEATS, UPGRADE_IDS } from '../../core/data'
import { maxTier, tierValue, upgradeCost } from '../../core/economy'
import type { UpgradeId } from '../../core/types'
import { formatCash } from '../format'
import { type I18nKey, t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { actCue, controller, version } from '../store'

/** Shown art per tier (index = tier - 1), and how the stat reads. */
const META: Record<UpgradeId, { icons: DecorSpriteId[]; title: I18nKey; desc: I18nKey; stat: (v: number) => string }> = {
  seats: { icons: ['stool', 'table', 'table'], title: 'seats', desc: 'seatsDesc', stat: (v) => String(BASE_SEATS + v) },
  promo: { icons: ['flag', 'lightbox', 'neon'], title: 'promo', desc: 'promoDesc', stat: (v) => `×${v}` },
  tips: { icons: ['plant', 'plant', 'spiritHouse'], title: 'tips', desc: 'tipsDesc', stat: (v) => `×${v}` },
  shade: { icons: ['parasol', 'parasolBig', 'parasolBig'], title: 'shade', desc: 'shadeDesc', stat: (v) => `${BASE_PATIENCE_SEC + v} ${t('sec')}` },
}

const SLOT_PX = 44

function DecorIcon({ id }: { id: DecorSpriteId }) {
  const s = DECOR[id]
  return <PixelIcon sprite={s} scale={Math.max(1, Math.floor(SLOT_PX / Math.max(s.w, s.h)))} />
}

export function UpgradesPanel() {
  void version.value
  const s = controller().state
  return (
    <ul class="list">
      {UPGRADE_IDS.map((id) => {
        const tier = s.upgrades[id]
        const max = maxTier(id)
        const maxed = tier >= max
        const cost = upgradeCost(id, tier)
        const m = META[id]
        const now = m.stat(tierValue(id, tier))
        return (
          <li class="row" key={id}>
            <span class={`slot${tier === 0 ? ' locked' : ''}`}>
              <DecorIcon id={m.icons[Math.min(tier, max - 1)]} />
            </span>
            <div class="info">
              <b>
                {t(m.title)} <span class="tier-pips" aria-label={`${tier}/${max}`}>{'●'.repeat(tier)}{'○'.repeat(max - tier)}</span>
              </b>
              <small>
                {t(m.desc)} {maxed ? now : `${now} → ${m.stat(tierValue(id, tier + 1))}`}
              </small>
            </div>
            <button class="btn buy" disabled={maxed || !canAfford(s, cost)} onClick={() => actCue('buy', (x) => buyUpgrade(x, id))}>
              {maxed ? <span class="btn-verb">{t('maxed')}</span> : <span class="btn-price">{formatCash(cost)}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
