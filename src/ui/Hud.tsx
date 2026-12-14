import { prestige } from '../core/actions'
import { LOCATIONS } from '../core/data'
import { canPrestige, prestigeStarsFor } from '../core/offline'
import { formatCash } from './format'
import { t } from './i18n'
import { OfflineModal } from './OfflineModal'
import { StaffPanel } from './panels/StaffPanel'
import { StationsPanel } from './panels/StationsPanel'
import { UpgradesPanel } from './panels/UpgradesPanel'
import { act, controller, openTab, prestigeOpen, type Tab, version } from './store'

const TABS: { id: Exclude<Tab, null>; label: () => string }[] = [
  { id: 'shop', label: () => t('tabShop') },
  { id: 'staff', label: () => t('tabStaff') },
  { id: 'upgrades', label: () => t('tabUpgrades') },
]

function PrestigeSheet() {
  if (!prestigeOpen.value) return null
  const s = controller().state
  const next = LOCATIONS[s.locationIndex + 1]
  return (
    <div class="modal-backdrop">
      <div class="modal">
        <h2>{t('prestigeTitle')} {next?.nameTh}</h2>
        <p>{t('prestigeBody')}</p>
        <p class="big">⭐ +{prestigeStarsFor(s)}</p>
        <div class="actions">
          <button onClick={() => (prestigeOpen.value = false)}>{t('cancel')}</button>
          <button
            class="primary"
            onClick={() => {
              act((x) => prestige(x, Date.now()))
              prestigeOpen.value = false
              void controller().save()
            }}
          >
            {t('confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}

export function Hud() {
  void version.value
  const s = controller().state
  const tab = openTab.value
  return (
    <>
      <header class="topbar">
        <div>
          <div class="cash">{formatCash(s.cash)}</div>
          <small>📍 {LOCATIONS[s.locationIndex].nameTh} · ⭐ {s.stars}</small>
        </div>
        {canPrestige(s) && (
          <button class="primary" onClick={() => (prestigeOpen.value = true)}>🚚 {t('prestige')}</button>
        )}
      </header>

      {s.lifetimeEarned.lt(20) && <div class="hint">{t('tapHint')}</div>}

      {tab && (
        <section class="sheet">
          {tab === 'shop' && <StationsPanel />}
          {tab === 'staff' && <StaffPanel />}
          {tab === 'upgrades' && <UpgradesPanel />}
        </section>
      )}

      <nav class="tabbar">
        {TABS.map((x) => (
          <button key={x.id} class={tab === x.id ? 'active' : ''} onClick={() => (openTab.value = tab === x.id ? null : x.id)}>
            {x.label()}
          </button>
        ))}
      </nav>

      <PrestigeSheet />
      <OfflineModal />
    </>
  )
}
