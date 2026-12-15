import { feedback } from '../app/feedback'
import { COIN, HOME, ICON, MOON, type Sprite, STAR, SUN, TAB_ICON } from '../art/pixels'
import { LOCATIONS } from '../core/data'
import { dayNumber, hourOfDay, isNight } from '../core/daytime'
import { seatCapacity } from '../core/economy'
import { canPrestige, nextLeaseCost } from '../core/offline'
import { formatCash } from './format'
import { type I18nKey, t } from './i18n'
import { Home } from './Home'
import { LocationMap } from './LocationMap'
import { usePresence } from './motion'
import { OfflineModal } from './OfflineModal'
import { Tutorial } from './Tutorial'
import { UnlockModal } from './UnlockModal'
import { VisitorModal } from './VisitorModal'
import { BoostChips } from './BoostChips'
import { PixelIcon } from './PixelIcon'
import { StaffPanel } from './panels/StaffPanel'
import { StationsPanel } from './panels/StationsPanel'
import { PantryPanel } from './panels/PantryPanel'
import { UpgradesPanel } from './panels/UpgradesPanel'
import { FarmHud } from './FarmHud'
import { controller, goHome, homeOpen, mapOpen, openTab, type Tab, version } from './store'
import { ShopNameModal } from './ShopNameModal'
import { VNPlayer } from './vn/VNPlayer'

type PanelTab = Exclude<Tab, null>
/** Tabs that open a sheet over the shop; the farm swaps the whole scene instead. */
type SheetTab = Exclude<PanelTab, 'farm'>

/** Each panel is a different object from the stall: the menu is the chalkboard. */
const TABS: Record<PanelTab, { icon: Sprite; label: I18nKey; skin: string }> = {
  shop: { icon: TAB_ICON.cart, label: 'tabShop', skin: 'board' },
  staff: { icon: TAB_ICON.chef, label: 'tabStaff', skin: 'clip' },
  upgrades: { icon: TAB_ICON.up, label: 'tabUpgrades', skin: 'card' },
  farm: { icon: TAB_ICON.farm, label: 'tabFarm', skin: '' },
  pantry: { icon: TAB_ICON.crate, label: 'tabPantry', skin: 'crate' },
}

/** Round pixel badge that holds the icon at the left end of a meter bar. */
function Medal({ sprite, scale = 3 }: { sprite: Sprite; scale?: number }) {
  return (
    <span class="medal">
      <span class="medal-face">
        <PixelIcon sprite={sprite} scale={scale} />
      </span>
    </span>
  )
}

function TabButton({ id }: { id: PanelTab }) {
  const open = openTab.value === id
  return (
    <button
      class={`slot-btn${open ? ' pressed' : ''}`}
      data-tut={`tab-${id}`}
      aria-pressed={open}
      onClick={() => {
        feedback.emit(open ? 'close' : 'open')
        openTab.value = open ? null : id
      }}
    >
      <PixelIcon sprite={TABS[id].icon} scale={1.5} />
      <span class="slot-label">{t(TABS[id].label)}</span>
    </button>
  )
}

function MoveButton() {
  const s = controller().state
  const lease = nextLeaseCost(s)
  const last = lease === null
  const ready = canPrestige(s)
  // Meter fills with cash saved toward the next lease.
  const progress = last ? 0 : Math.min(1, s.cash.div(lease).toNumber())
  return (
    <button
      class={`slot-btn move${ready ? ' ready' : ''}`}
      data-tut="move"
      aria-haspopup="dialog"
      onClick={() => {
        feedback.emit('open')
        mapOpen.value = true
      }}
      aria-label={last ? t('prestige') : `${t('prestige')} ${Math.floor(progress * 100)}%`}
    >
      <PixelIcon sprite={ICON.truck} scale={3} />
      {!last && (
        <span class="meter" aria-hidden="true">
          <i style={{ width: `${progress * 100}%` }} />
        </span>
      )}
      <span class="slot-label">{t('prestige')}</span>
    </button>
  )
}

/** Waiting customers against seats, one cell per seat. */
function SeatsBar() {
  const s = controller().state
  const cap = seatCapacity(s)
  const used = Math.min(cap, s.queue.length)
  return (
    <div class="bar" role="img" aria-label={`${t('queue')} ${used}/${cap}`}>
      <Medal sprite={ICON.stool} />
      <span class="well cells">
        {Array.from({ length: cap }, (_, i) => (
          <i key={i} class={i < used ? 'on' : undefined} />
        ))}
        <span class="cells-count">
          {used}/{cap}
        </span>
      </span>
    </div>
  )
}

/** In-game day count and clock, e.g. "วันที่ 12 · 18:30". */
function DayBadge() {
  const s = controller().state
  const hour = hourOfDay(s.worldTimeSec)
  const night = isNight(hour)
  const hh = Math.floor(hour)
  const mm = Math.floor((hour - hh) * 6) * 10
  const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  const day = dayNumber(s.worldTimeSec)
  return (
    <div class={`soi-day${night ? ' night' : ''}`} aria-label={`${t('day')} ${day} ${clock}`}>
      <PixelIcon sprite={night ? MOON : SUN} scale={2} />
      <span>
        {t('day')} {day}
      </span>
      <span class="soi-clock">{clock}</span>
    </div>
  )
}

export function Hud() {
  // Home keeps the same slot in the tree either way, so it can play its exit over the HUD.
  const home = homeOpen.value
  return (
    <>
      {!home && <HudBody />}
      <Home />
      <VNPlayer />
      <ShopNameModal />
    </>
  )
}

function HudBody() {
  // Subscribe here: signals skip re-rendering a prop-less child that reads no changed signal.
  void version.value
  const s = controller().state
  const tab = openTab.value
  const farm = tab === 'farm'
  const { item: shown, leaving } = usePresence<SheetTab>(farm ? null : tab)
  const loc = LOCATIONS[s.locationIndex]
  return (
    <>
      {farm && <FarmHud />}

      {!farm && <header class="hud-top">
        <div class="meters">
          <div class="bar cash" aria-live="off">
            <Medal sprite={COIN} />
            <span class="well">
              <span class="cash-amount">{formatCash(s.cash)}</span>
            </span>
          </div>
          <SeatsBar />
          <BoostChips />
        </div>
        <div class="soi">
          <div class="soi-sign">
            <span class="soi-th">{loc.nameTh}</span>
            <span class="soi-en">{loc.nameEn}</span>
          </div>
          <div class="soi-row">
            <button class="home-btn" aria-label={t('home')} onClick={goHome}>
              <PixelIcon sprite={HOME} scale={2} />
            </button>
            <div class="soi-stars" aria-label={`${s.stars} ${t('stars')}`}>
              <PixelIcon sprite={STAR} scale={2} />
              {s.stars}
            </div>
          </div>
          <DayBadge />
        </div>
      </header>}

      {/* The shop tutorial points at the cart, which the farm hides. */}
      {!farm && <Tutorial />}

      {shown && (
        <section
          class={`panel sheet ${TABS[shown].skin} at-${shown}${leaving ? ' leaving' : ''}`}
          aria-label={t(TABS[shown].label)}
        >
          <h2 class="panel-title">
            <span key={shown} class="title-swap">
              <PixelIcon sprite={TABS[shown].icon} scale={1} />
              {t(TABS[shown].label)}
            </span>
            <button class="close" aria-label={t('close')} onClick={() => {
              feedback.emit('close')
              openTab.value = null
            }}>
              <PixelIcon sprite={ICON.close} scale={2} />
            </button>
          </h2>
          <div key={shown} class="panel-body scroll">
            {shown === 'shop' && <StationsPanel />}
            {shown === 'staff' && <StaffPanel />}
            {shown === 'upgrades' && <UpgradesPanel />}
            {shown === 'pantry' && <PantryPanel />}
          </div>
        </section>
      )}

      <nav class="hotbar">
        <TabButton id="shop" />
        <TabButton id="staff" />
        <TabButton id="upgrades" />
        <TabButton id="farm" />
        <TabButton id="pantry" />
        <MoveButton />
      </nav>

      <LocationMap />
      <UnlockModal />
      <VisitorModal />
      <OfflineModal />
    </>
  )
}
