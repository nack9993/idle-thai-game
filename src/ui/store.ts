import { signal } from '@preact/signals'
import type { GameController } from '../app/controller'
import { type SeedTap, type SeedTray } from '../app/seedTray'
import { TUTORIAL_DONE } from '../app/tutorial'
import { createRewardGate } from '../app/rewardGate'
import { createMailbox } from '../app/mailbox'
import { createShop, type WarpPay } from '../app/shop'
import { storeBackend } from '../platform/iap'
import { fetchMail } from '../platform/mail'
import { localStorageStore } from '../platform/storage'
import { formatCash } from './format'
import { t } from './i18n'
import { track } from '../platform/analytics'
import { showRewardedAd } from '../platform/rewards'
import type { Resolution } from '../app/saveSync'
import type { Account, Provider } from '../platform/firebase'
import { type Cue, feedback } from '../app/feedback'
import type { Decimal } from '../core/decimal'
import { spawnIntervalSec } from '../core/economy'
import { type FarmSpot, type HarvestSpot, harvestWaste } from '../core/farm'
import { buyPlant } from '../core/actions'
import { STARTER_CHARACTERS, type CharacterId } from '../core/customers'
import type { AnimalId, GameEvent, GameState, IngredientId, StationId } from '../core/types'
import { type Insets, NO_INSETS } from '../render/farmLayout'

/** Bumped whenever game state changes; components read it to re-render. */
export const version = signal(0)
export const bump = () => {
  version.value++
}

export type Tab = 'shop' | 'staff' | 'upgrades' | 'farm' | 'pantry' | null
export const openTab = signal<Tab>(null)
/** Tabs inside the manage sheet. */
export const MANAGE_TABS = ['shop', 'staff', 'upgrades'] as const
export type ManageTab = (typeof MANAGE_TABS)[number]
export const isManageTab = (tab: Tab): tab is ManageTab => (MANAGE_TABS as readonly Tab[]).includes(tab)
/** The manage tab used last; the manage button opens it again. */
export const manageTab = signal<ManageTab>('shop')
/** The farm's seed tray; null while it is closed. */
export const seedTray = signal<SeedTray | null>(null)
/** The locked pen whose reason shows; a new object per tap, so tapping again restarts its time. */
export const farmTip = signal<{ pen: AnimalId } | null>(null)
/** Farm buildings with a popover (the compost heap is only decor). */
export type FarmObject = 'barn' | 'sign'
/** Farm object, or plot / pen, whose popover is open (tapped in the farm scene or on its level tag). */
export const farmPopover = signal<FarmObject | FarmSpot | null>(null)
/** Safe-area insets (screen CSS px); main measures them at boot and on resize. */
export const safeInsets = signal<Insets>(NO_INSETS)
export const offlineReward = signal<Decimal | null>(null)
/** Location map: where the player looks ahead and moves the shop. */
export const mapOpen = signal(false)
/** Locked station the player tapped on the cart; drives the unlock dialog. */
export const unlockPrompt = signal<StationId | null>(null)
/** A harvest that would be thrown away because its shelf is full, waiting for the player to confirm; `run` does it. */
export const harvestPrompt = signal<{ lost: Partial<Record<IngredientId, number>>; run: () => void } | null>(null)

/** Harvests `spot` with `run`, asking first when its shelf is full. */
export function harvestOrAsk(spot: HarvestSpot, run: () => void): void {
  const lost = harvestWaste(controller().state, spot)
  if (!lost) return run()
  feedback.emit('open')
  harvestPrompt.value = { lost, run }
}

/** The visitor's offer is open; they wait by the cart until it is claimed or turned down. */
export const visitorPrompt = signal(false)
/** Title screen shown on every launch; a saved shop runs behind it, a new one waits (see `shopHeld`). */
export const homeOpen = signal(true)
/** True while the current game has never been saved: Home hides the save card and reset. */
export const isNewGame = signal(false)
/** Tutorial progress: index into STEPS, or TUTORIAL_DONE. Loaded in main before the HUD mounts. */
export const tutorialStep = signal(0)
/** The one-off "you can move" hint has been seen (the map was opened). */
export const moveHintSeen = signal(false)
/** Screen rect (CSS px) of a cart slot, for the tutorial hand; set by main from the scene. */
export let stationRect: (id: StationId) => DOMRect | null = () => null
export function setStationRect(fn: (id: StationId) => DOMRect | null): void {
  stationRect = fn
}

/** The opening story is playing: 'new' leads into naming the shop, 'replay' goes back to Home. */
export const storyOpen = signal<'new' | 'replay' | null>(null)

/** Shop name dialog: 'start' names a new shop before its first sale, 'rename' edits it later. */
export const nameDialog = signal<'start' | 'rename' | null>(null)

/** Signed-in cloud account (anonymous until linked); null while signed out or offline. */
export const account = signal<Account | null>(null)
/** Local and cloud saves both have progress: the player must pick one for account `uid`. */
export type SavePick = Extract<Resolution, { kind: 'ask' }> & { cloudBlob: string; uid: string }
export const savePick = signal<SavePick | null>(null)
/** When the save last reached the cloud (epoch ms). */
export const lastSync = signal<number | null>(null)
/** The cloud save was written by a newer app version; this one will not touch it. */
export const cloudTooNew = signal(false)
/** Runs after a successful prestige; main points it at an immediate cloud upload. */
export const onPrestige = signal<(() => void) | null>(null)

/** Account actions; set by main only when Firebase is configured, so null hides the Account row. */
export interface CloudActions {
  /** Resolves 'failed' on a real error; a cancelled sign-in counts as 'done'. */
  link(p: Provider): Promise<'done' | 'failed'>
  signOut(): Promise<void>
  /** Applies the player's pick for the open `savePick`, then closes it. */
  pick(which: 'local' | 'cloud'): Promise<void>
  /** Erases progress; also erases the cloud save while the sync is armed. */
  reset(): Promise<void>
  /** Deletes the linked account, its cloud save and this device's save. 'cancelled' = re-sign-in dismissed. */
  deleteAccount(): Promise<'done' | 'cancelled' | 'failed'>
}
export const cloudActions = signal<CloudActions | null>(null)

/** Offline earnings held back until the player leaves Home. */
export const pendingOffline = signal<Decimal | null>(null)

/** Adds offline earnings to whichever dialog should show them: held while Home is up. */
export function creditOffline(earned: Decimal): void {
  if (!earned.gt(0)) return
  if (homeOpen.value) pendingOffline.value = pendingOffline.value ? pendingOffline.value.add(earned) : earned
  else offlineReward.value = offlineReward.value ? offlineReward.value.add(earned) : earned
}

/** Back to the title screen from the game: closes any open panel and saves first. */
export function goHome(): void {
  openTab.value = null
  farmPopover.value = null
  unlockPrompt.value = null
  mapOpen.value = false
  giftShopOpen.value = false
  mailOpen.value = false
  albumOpen.value = false
  // The game now has a save, so Home shows the receipt and "play" rather than a fresh start.
  isNewGame.value = false
  void controller().save()
  homeOpen.value = true
}

/** A new game stands still behind the title, the opening story and the naming dialog, until play starts. */
export function shopHeld(): boolean {
  return isNewGame.value && homeOpen.value
}

/** Leaves Home for the game, then shows any held offline earnings. */
export function startPlaying(): void {
  // The first customer walks up right away: the tutorial already points at the cart.
  if (shopHeld()) controller().dispatch((s) => void (s.spawnTimerSec = spawnIntervalSec(s)))
  homeOpen.value = false
  if (pendingOffline.value) offlineReward.value = pendingOffline.value
  pendingOffline.value = null
}

let controllerRef: GameController | null = null
export function setController(c: GameController): void {
  controllerRef = c
}
export function controller(): GameController {
  if (!controllerRef) throw new Error('controller not set')
  return controllerRef
}

/** The one reward gate: VIP, the daily ad cap and one-ad-at-a-time apply to every placement. */
export const rewards = createRewardGate({
  state: () => controller().state,
  now: () => Date.now(),
  showAd: showRewardedAd,
  onResult: (placement, outcome) => track('ad_result', { placement, outcome }),
})

/** The real-money store; null hides every way into it. */
export const shop =
  storeBackend &&
  createShop({
    state: () => controller().state,
    backend: storeBackend,
    store: localStorageStore,
    changed: bump,
    save: () => controller().save(),
    recovered: (paid) => (shopNotice.value = warpNotice(paid)),
  })
export const giftShopOpen = signal(false)
export const GIFT_SEEN_KEY = 'sfi.giftShop.seen'
/** The store was opened on this device before; until then its button glows. */
export const giftSeen = signal(false)

/** News and gifts from the team. */
export const mailbox = createMailbox({
  state: () => controller().state,
  store: localStorageStore,
  fetch: fetchMail,
  now: () => Date.now(),
  changed: bump,
  save: () => controller().save(),
})
export const mailOpen = signal(false)
/** The customer album is open. */
export const albumOpen = signal(false)
/** Customers just served for the first time, waiting to show their welcome card; the first one shows. */
export const metCards = signal<CharacterId[]>([])

/** Queues a welcome card for each newly met customer in `events`. The two starters are there from the start, so they get none. */
export function queueMetCards(events: readonly GameEvent[]): void {
  const met = events.flatMap((e) => (e.type === 'customerMet' && !STARTER_CHARACTERS.includes(e.character) ? [e.character] : []))
  if (met.length) metCards.value = [...metCards.value, ...met.filter((c) => !metCards.value.includes(c))]
}
export const starterOfferOpen = signal(false)
/** How the last purchase or restore ended; set until the player dismisses it. `cash` is what a time-warp paid, ready to show. */
export const shopNotice = signal<{ ok: boolean; title: string; body: string; cash?: string } | null>(null)

/** The notice for a time-warp paid out: the cash, and the dishes it stands for. */
export function warpNotice({ cash, dishes, hours }: WarpPay): { ok: boolean; title: string; body: string; cash: string } {
  const body = t('warpSold').replace('{dishes}', dishes.toLocaleString('en-US')).replace('{n}', String(hours))
  return { ok: true, title: t('thanksTitle'), body, cash: `+${formatCash(cash)}` }
}

/** In the shop with nothing on top of it, so an offer may open without interrupting. */
export function screenClear(): boolean {
  return nothingOpen() && metCards.value.length === 0
}

/** No dialog, panel or story covers the shop; the welcome card waits for this. */
export function nothingOpen(): boolean {
  return (
    !homeOpen.value && !storyOpen.value && !nameDialog.value && !savePick.value &&
    openTab.value === null && !mapOpen.value && !unlockPrompt.value && !visitorPrompt.value && !offlineReward.value &&
    !giftShopOpen.value && !mailOpen.value && !albumOpen.value && !starterOfferOpen.value && !shopNotice.value &&
    tutorialStep.value >= TUTORIAL_DONE
  )
}

/** Runs an action against game state and re-renders. */
export function act<T>(fn: (s: GameState) => T): T {
  const r = controller().dispatch(fn)
  bump()
  return r
}

/** Runs a purchase-like action; when it succeeds, the player feels `cue`. */
export function actCue(cue: Cue, fn: (s: GameState) => boolean): boolean {
  const ok = act(fn)
  if (ok) feedback.emit(cue)
  return ok
}

/** Carries out a tap on a seed: sows if it asks to, then shows the tray it leaves. */
export function applySeedTap({ tray, sow }: SeedTap): void {
  if (sow && !actCue('plant', (s) => buyPlant(s, sow.plot, sow.seed))) return feedback.emit('deny')
  seedTray.value = tray
}
