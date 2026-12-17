import { feedback } from '../app/feedback'
import { INGREDIENT } from '../art/farm'
import { ICON, type Sprite, TAB_ICON } from '../art/pixels'
import { LOCATIONS } from '../core/data'
import { darkness, dayNumber, hourOfDay } from '../core/daytime'
import { seatCapacity } from '../core/economy'
import { readyIngredient } from '../core/farm'
import { canPrestige, nextLeaseCost } from '../core/offline'
import type { IngredientId } from '../core/types'
import { formatCash } from './format'
import { getLang, type I18nKey, t } from './i18n'
import { Home } from './Home'
import { LocationMap } from './LocationMap'
import { usePresence } from './motion'
import { OfflineModal } from './OfflineModal'
import { Tutorial } from './Tutorial'
import { HarvestModal } from './HarvestModal'
import { UnlockModal } from './UnlockModal'
import { VisitorModal } from './VisitorModal'
import { BoostChips } from './BoostChips'
import { Mailbox, MailButton } from './Mailbox'
import { PixelIcon } from './PixelIcon'
import { StaffPanel } from './panels/StaffPanel'
import { StationsPanel } from './panels/StationsPanel'
import { PantryPanel } from './panels/PantryPanel'
import { UpgradesPanel } from './panels/UpgradesPanel'
import { FarmHud } from './FarmHud'
import { GiftButton, GiftShop, ShopNotice, StarterOfferModal } from './GiftShop'
import { controller, goHome, homeOpen, isManageTab, MANAGE_TABS, type ManageTab, manageTab, mapOpen, openTab, type Tab, version } from './store'
import { SavePickModal } from './SavePickModal'
import { ShopNameModal } from './ShopNameModal'
import { VNPlayer } from './vn/VNPlayer'

type PanelTab = Exclude<Tab, null>
/** Tabs that open a sheet over the shop; the farm swaps the whole scene instead. */
type SheetTab = Exclude<PanelTab, 'farm'>

/** Each panel is a different object from the stall: the menu is the chalkboard. */
const TABS: Record<PanelTab, { icon: Sprite; label: I18nKey; skin: string }> = {
  shop: { icon: TAB_ICON.cart, label: 'tabShop', skin: 'board' },
  staff: { icon: TAB_ICON.chef, label: 'tabStaff', skin: 'clip' },
  upgrades: { icon: TAB_ICON.decor, label: 'tabUpgrades', skin: 'card' },
  farm: { icon: TAB_ICON.farm, label: 'tabFarm', skin: '' },
  pantry: { icon: TAB_ICON.crate, label: 'tabPantry', skin: 'crate' },
}

/** `ready` is something to collect behind this button, shown in a bubble on its corner. */
function SlotButton({ icon, label, tut, open, ready = null, onToggle }: { icon: Sprite; label: I18nKey; tut: string; open: boolean; ready?: IngredientId | null; onToggle: () => void }) {
  return (
    <button
      class={`slot-btn${open ? ' pressed' : ''}`}
      data-tut={tut}
      aria-pressed={open}
      onClick={() => {
        feedback.emit(open ? 'close' : 'open')
        onToggle()
      }}
    >
      <PixelIcon sprite={icon} scale={1.5} />
      {ready && (
        <span class="slot-ready" role="img" aria-label={t('farmReady')}>
          <span><PixelIcon sprite={INGREDIENT[ready]} scale={1.5} /></span>
        </span>
      )}
      <span class="slot-label">{t(label)}</span>
    </button>
  )
}

function TabButton({ id }: { id: 'farm' | 'pantry' }) {
  const open = openTab.value === id
  // The farm's own button also leads back out, which the tutorial points at separately.
  const tut = id === 'farm' && open ? 'leave-farm' : `tab-${id}`
  // Subscribe: signals skip re-rendering when no prop changed, and crops ripen on their own.
  void version.value
  const ready = id === 'farm' && !open ? readyIngredient(controller().state) : null
  return <SlotButton ready={ready} icon={TABS[id].icon} label={TABS[id].label} tut={tut} open={open} onToggle={() => (openTab.value = open ? null : id)} />
}

/** Shop, staff and decor share one button; it opens whichever of them was used last. */
function ManageButton() {
  const open = isManageTab(openTab.value)
  return (
    <SlotButton icon={TAB_ICON.cart} label="tabManage" tut="tab-manage" open={open} onToggle={() => (openTab.value = open ? null : manageTab.value)} />
  )
}

function ManageTabs({ current }: { current: ManageTab }) {
  return (
    <div class="manage-tabs" role="tablist" aria-label={t('tabManage')}>
      {MANAGE_TABS.map((id) => (
        <button
          key={id}
          class="manage-tab"
          role="tab"
          data-tut={`tab-${id}`}
          aria-selected={id === current}
          onClick={() => {
            if (id === current) return
            feedback.emit('open')
            manageTab.value = id
            openTab.value = id
          }}
        >
          <PixelIcon sprite={TABS[id].icon} scale={1} />
          {t(TABS[id].label)}
        </button>
      ))}
    </div>
  )
}

/** The location's name board; tapping it opens the map, and the meter fills with cash saved toward the next lease. */
function LocationSign() {
  // Subscribe: signals skip re-rendering a prop-less child that reads no changed signal.
  void version.value
  const s = controller().state
  const loc = LOCATIONS[s.locationIndex]
  const lease = nextLeaseCost(s)
  const ready = canPrestige(s)
  const progress = lease === null ? 0 : Math.min(1, s.cash.div(lease).toNumber())
  const name = getLang() === 'th' ? loc.nameTh : loc.nameEn
  return (
    <button
      class={`soi-move${ready ? ' ready' : ''}`}
      data-tut="move"
      aria-haspopup="dialog"
      aria-label={lease === null ? `${name}, ${t('prestige')}` : `${name}, ${t('prestige')} ${Math.floor(progress * 100)}%`}
      onClick={() => {
        feedback.emit('open')
        mapOpen.value = true
      }}
    >
      <span class="soi-sign">
        <span class="soi-th">{loc.nameTh}</span>
        <span class="soi-en">{loc.nameEn}</span>
      </span>
      {lease !== null && (
        <span class="soi-meter" aria-hidden="true">
          <PixelIcon sprite={ICON.truck} scale={2} />
          <span class="meter">
            <i style={{ width: `${progress * 100}%` }} />
          </span>
        </span>
      )}
      {ready && <span class="red-dot" aria-hidden="true" />}
    </button>
  )
}

/** Waiting customers against seats, one cell per seat; the count sits under the bar. */
function SeatsBar() {
  const s = controller().state
  const cap = seatCapacity(s)
  const used = Math.min(cap, s.queue.length)
  return (
    <div class="seats" role="img" aria-label={`${t('queue')} ${used}/${cap}`}>
      <div class="bar seat-bar">
        <span class="cells">
          {Array.from({ length: cap }, (_, i) => (
            <i key={i} class={i < used ? 'on' : undefined} />
          ))}
        </span>
      </div>
      <span class="cells-count">
        {used}/{cap}
      </span>
    </div>
  )
}

/** In-game day count and clock, e.g. "วันที่ 12 · 18:30", on a noon, dusk/dawn or night pill. */
function DayBadge() {
  const s = controller().state
  const hour = hourOfDay(s.worldTimeSec)
  const dark = darkness(hour)
  const phase = dark === 0 ? 'noon' : dark === 1 ? 'night' : 'dusk'
  const hh = Math.floor(hour)
  const mm = Math.floor((hour - hh) * 6) * 10
  const clock = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  const day = dayNumber(s.worldTimeSec)
  return (
    <div class={`soi-day ${phase}`} aria-label={`${t('day')} ${day} ${clock}`}>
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
      <SavePickModal />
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
  const managing = shown && isManageTab(shown) ? shown : null
  return (
    <>
      {farm && <FarmHud />}

      {!farm && <header class="hud-top">
        <div class="meters">
          <div class="bar cash" aria-live="off">
            <span class="cash-amount">{formatCash(s.cash)}</span>
          </div>
          <SeatsBar />
          <div class="side-btns">
            <GiftButton />
            <MailButton />
          </div>
          <BoostChips />
        </div>
        <div class="soi">
          <LocationSign />
          <div class="soi-row">
            <button class="home-btn" aria-label={t('home')} onClick={goHome} />
            <div class="soi-stars" aria-label={`${s.stars} ${t('stars')}`}>
              {s.stars}
            </div>
          </div>
          <DayBadge />
        </div>
      </header>}

      <Tutorial />

      {shown && (
        <section
          class={`panel sheet ${TABS[shown].skin} ${managing ? 'manage' : `at-${shown}`}${leaving ? ' leaving' : ''}`}
          aria-label={t(managing ? 'tabManage' : TABS[shown].label)}
        >
          <h2 class="panel-title">
            {managing ? (
              <ManageTabs current={managing} />
            ) : (
              <span class="title-swap">
                <PixelIcon sprite={TABS[shown].icon} scale={1} />
                {t(TABS[shown].label)}
              </span>
            )}
            <button class="close" aria-label={t('close')} onClick={() => {
              feedback.emit('close')
              openTab.value = null
            }}>
              <PixelIcon sprite={ICON.close} scale={2} />
            </button>
          </h2>
          <div key={shown} class="panel-body scroll" role={managing ? 'tabpanel' : undefined} aria-label={managing ? t(TABS[managing].label) : undefined}>
            {shown === 'shop' && <StationsPanel />}
            {shown === 'staff' && <StaffPanel />}
            {shown === 'upgrades' && <UpgradesPanel />}
            {shown === 'pantry' && <PantryPanel />}
          </div>
        </section>
      )}

      <nav class="hotbar">
        <ManageButton />
        <TabButton id="farm" />
        <TabButton id="pantry" />
      </nav>

      <LocationMap />
      <UnlockModal />
      <HarvestModal />
      <VisitorModal />
      <OfflineModal />
      <GiftShop />
      <Mailbox />
      <StarterOfferModal />
      <ShopNotice />
    </>
  )
}
