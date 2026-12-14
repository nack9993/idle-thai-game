import { COIN, ICON, type Sprite, STAR } from '../art/pixels'
import { prestige } from '../core/actions'
import { LOCATIONS } from '../core/data'
import { canPrestige, prestigeStarsFor } from '../core/offline'
import { formatCash } from './format'
import { type I18nKey, t } from './i18n'
import { OfflineModal } from './OfflineModal'
import { PixelIcon } from './PixelIcon'
import { StaffPanel } from './panels/StaffPanel'
import { StationsPanel } from './panels/StationsPanel'
import { UpgradesPanel } from './panels/UpgradesPanel'
import { act, controller, openTab, prestigeOpen, type Tab, version } from './store'

type PanelTab = Exclude<Tab, null>

const TABS: Record<PanelTab, { icon: Sprite; label: I18nKey }> = {
  shop: { icon: ICON.cart, label: 'tabShop' },
  staff: { icon: ICON.chef, label: 'tabStaff' },
  upgrades: { icon: ICON.up, label: 'tabUpgrades' },
}

function TabButton({ id, corner }: { id: PanelTab; corner: string }) {
  const open = openTab.value === id
  return (
    <button
      class={`tile ${corner}${open ? ' pressed' : ''}`}
      aria-pressed={open}
      onClick={() => (openTab.value = open ? null : id)}
    >
      <PixelIcon sprite={TABS[id].icon} scale={3} />
      <span class="tile-label">{t(TABS[id].label)}</span>
    </button>
  )
}

function MoveButton() {
  const s = controller().state
  const req = LOCATIONS[s.locationIndex].prestigeRequirement
  const last = !Number.isFinite(req)
  const ready = canPrestige(s)
  const progress = last ? 0 : Math.min(1, s.runEarned.div(req).toNumber())
  return (
    <button
      class={`tile br${ready ? ' ready' : ''}`}
      disabled={!ready}
      onClick={() => (prestigeOpen.value = true)}
      aria-label={last ? t('prestige') : `${t('prestige')} ${Math.floor(progress * 100)}%`}
    >
      <PixelIcon sprite={ICON.truck} scale={3} />
      <span class="tile-label">{t('prestige')}</span>
      {!last && (
        <span class="tile-meter" aria-hidden="true">
          <i style={{ width: `${progress * 100}%` }} />
        </span>
      )}
    </button>
  )
}

function PrestigeSheet() {
  if (!prestigeOpen.value) return null
  const s = controller().state
  const next = LOCATIONS[s.locationIndex + 1]
  return (
    <div class="modal-backdrop">
      <div class="panel modal" role="dialog" aria-labelledby="prestige-title">
        <h2 id="prestige-title" class="panel-title">
          <PixelIcon sprite={ICON.truck} scale={2} /> {t('prestigeTitle')} {next?.nameTh}
        </h2>
        <div class="panel-body">
          <p>{t('prestigeBody')}</p>
          <p class="big">
            <PixelIcon sprite={STAR} scale={3} /> +{prestigeStarsFor(s)}
          </p>
          <div class="actions">
            <button class="btn" onClick={() => (prestigeOpen.value = false)}>{t('cancel')}</button>
            <button
              class="btn go"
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
    </div>
  )
}

export function Hud() {
  void version.value
  const s = controller().state
  const tab = openTab.value
  const loc = LOCATIONS[s.locationIndex]
  return (
    <>
      <header class="hud-row top">
        <TabButton id="shop" corner="tl" />
        <div class="soi">
          <div class="soi-sign">
            <span class="soi-th">{loc.nameTh}</span>
            <span class="soi-en">{loc.nameEn}</span>
          </div>
          <div class="soi-stars" aria-label={`${s.stars} ${t('stars')}`}>
            <PixelIcon sprite={STAR} scale={2} />
            {s.stars}
          </div>
        </div>
        <TabButton id="upgrades" corner="tr" />
      </header>

      {s.lifetimeEarned.lt(20) && !tab && <div class="hint">{t('tapHint')}</div>}

      {tab && (
        <section class="panel sheet" aria-label={t(TABS[tab].label)}>
          <h2 class="panel-title">
            <PixelIcon sprite={TABS[tab].icon} scale={2} />
            {t(TABS[tab].label)}
            <button class="close" aria-label={t('close')} onClick={() => (openTab.value = null)}>
              <PixelIcon sprite={ICON.close} scale={2} />
            </button>
          </h2>
          <div class="panel-body scroll">
            {tab === 'shop' && <StationsPanel />}
            {tab === 'staff' && <StaffPanel />}
            {tab === 'upgrades' && <UpgradesPanel />}
          </div>
        </section>
      )}

      <footer class="hud-row bottom">
        <TabButton id="staff" corner="bl" />
        <div class="cash" aria-live="off">
          <PixelIcon sprite={COIN} scale={4} class="cash-coin" />
          <span class="cash-amount">{formatCash(s.cash)}</span>
        </div>
        <MoveButton />
      </footer>

      <PrestigeSheet />
      <OfflineModal />
    </>
  )
}
