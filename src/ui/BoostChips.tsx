import { VISITOR_PROPS } from '../art/characters'
import { TIMED_BOOST_IDS } from '../core/boosts'
import { visitorLook } from '../render/visitorLook'
import { formatCountdown } from './format'
import { t } from './i18n'
import { PixelIcon } from './PixelIcon'
import { controller, version } from './store'

/** Active timed boosts under the cash bar, each with its time left. */
export function BoostChips() {
  void version.value
  const boosts = controller().state.boosts
  const active = TIMED_BOOST_IDS.filter((id) => (boosts[id] ?? 0) > 0)
  if (active.length === 0) return null
  return (
    <div class="boost-chips">
      {active.map((id) => {
        const left = formatCountdown(boosts[id]!)
        return (
          <span key={id} class="boost-chip" aria-label={`${t(`boostChip_${id}`)} ${left}`}>
            <PixelIcon sprite={VISITOR_PROPS[visitorLook(id).prop]} scale={2} />
            <span class="boost-chip-label">{t(`boostChip_${id}`)}</span>
            <span class="boost-chip-time">{left}</span>
          </span>
        )
      })}
    </div>
  )
}
