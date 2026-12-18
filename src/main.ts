import { effect } from '@preact/signals'
import { Application } from 'pixi.js'
import { h, render } from 'preact'
import { GameController } from './app/controller'
import type { CloudHooks } from './cloudBoot'
import { cuesFromTap, cuesFromTick, feedback } from './app/feedback'
import { buyAnimal, buyPlot, collectPen, harvest, tapCustomer, tapStation } from './core/actions'
import { engageVisitor } from './core/boosts'
import { canGrow, isRipe, penReady } from './core/farm'
import { applyOffline } from './core/offline'
import type { GameEvent, GameState } from './core/types'
import { HAPTICS_KEY, hapticSink, parseHaptics, setHapticsEnabled } from './platform/haptics'
import { parseSound, setSoundEnabled, SOUND_KEY, soundSink, suspendAudio, unlockAudio } from './platform/sound'
import { playMusic, resumeMusic, setMusicQuiet } from './platform/music'
import { MAIL_STALE_MS } from './app/mailbox'
import { trackFor } from './app/musicTrack'
import { LOCATIONS } from './core/data'
import { hourOfDay, isNight } from './core/daytime'
import { track } from './platform/analytics'
import { storeBackend } from './platform/iap'
import { ads } from './platform/rewards'
import { localStorageStore } from './platform/storage'
import { uiZoom } from './render/layout'
import { fitGameBox, gameSize } from './app/viewport'
import { FarmScene } from './render/farmScene'
import { ShopScene } from './render/scene'
import { formatCash, formatCashFine, formatPriceTag } from './ui/format'
import { Hud } from './ui/Hud'
import { measureSafeInsets } from './ui/safeInsets'
import { getLang, LANG_KEY, parseLang, setLang, t } from './ui/i18n'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jersey-10/400.css'
// Handwriting for the customer album; Thai and Latin only.
import '@fontsource/itim/thai-400.css'
import '@fontsource/itim/latin-400.css'
import './ui/hud.css'
import {
  actCue, bump, creditOffline, queueMetCards, farmPopover, GIFT_SEEN_KEY, giftSeen, harvestOrAsk, mailbox, safeInsets, homeOpen, isNewGame, offlineReward, storyOpen, version, moveHintSeen, nameDialog, openTab, rewards, farmTip, seedTray, setController, screenClear, setStationRect, shop, shopHeld, starterOfferOpen, tutorialStep, unlockPrompt, visitorPrompt,
} from './ui/store'
import { finishTutorial, MOVE_HINT_KEY, TUTORIAL_KEY } from './ui/Tutorial'
import { loadVnPrefs } from './ui/vn/prefs'
import { tapEmptyPlot } from './app/seedTray'
import { beforeFirstSale, parseProgress } from './app/tutorial'
import { createStarterOffer } from './app/starterOffer'

async function boot() {
  const controller = new GameController(localStorageStore, Date.now)
  setController(controller)
  const lang = parseLang(await localStorageStore.get(LANG_KEY), navigator.languages)
  setLang(lang)
  document.documentElement.lang = lang
  setHapticsEnabled(parseHaptics(await localStorageStore.get(HAPTICS_KEY)))
  feedback.add(hapticSink)
  setSoundEnabled(parseSound(await localStorageStore.get(SOUND_KEY)))
  feedback.add(soundSink)
  await loadVnPrefs()
  // Audio may only start from a gesture; every tap also wakes a context iOS suspended.
  const wake = () => {
    unlockAudio()
    resumeMusic()
  }
  window.addEventListener('pointerdown', wake, { capture: true, passive: true })
  if (import.meta.env.DEV) feedback.add((cue) => console.debug('[cue]', cue))
  const { offline, isNew } = await controller.load()
  isNewGame.value = isNew
  tutorialStep.value = parseProgress(await localStorageStore.get(TUTORIAL_KEY), isNew || beforeFirstSale(controller.state))
  moveHintSeen.value = (await localStorageStore.get(MOVE_HINT_KEY)) === '1'
  giftSeen.value = (await localStorageStore.get(GIFT_SEEN_KEY)) === '1'
  const starterOffer = createStarterOffer({ state: () => controller.state, store: localStorageStore })
  await starterOffer.load()
  // Home is up at launch, so this is held until the player taps play.
  creditOffline(offline.earned)

  // Canvas text needs the fonts in memory before the first label is drawn.
  await Promise.all([
    document.fonts.load('700 16px "Chakra Petch"', 'อร่อย'),
    document.fonts.load('600 16px "Chakra Petch"', 'อร่อย'),
    document.fonts.load('16px "Jersey 10"'),
  ])

  fitGameBox()
  const app = new Application()
  await app.init({
    // The game box (app/viewport.ts), so a desktop window draws it as a centred column.
    resizeTo: document.getElementById('game')!,
    background: 0x9d968f,
    antialias: false,
    roundPixels: true,
    resolution: devicePixelRatio,
    autoDensity: true,
  })
  document.getElementById('game')!.appendChild(app.canvas)

  const scene = new ShopScene(app, formatCash, devicePixelRatio)
  scene.formatFloat = formatCashFine
  scene.marketLabel = (cost) => `${t('market')} −${cost}`
  setStationRect((id) => scene.stationScreenRect(id))
  effect(() => scene.setTitleLights(homeOpen.value && storyOpen.value === null))
  scene.onSignTap = () => {
    if (!homeOpen.value) nameDialog.value = 'rename'
  }
  scene.onVisitorTap = () => {
    if (homeOpen.value || visitorPrompt.value) return
    if (controller.dispatch(engageVisitor)) {
      visitorPrompt.value = true
      if (!rewards.free()) track('ad_offered', { placement: 'visitor' })
      bump()
    }
  }
  /** Runs a tap that cooks or serves, with its animation and sound. */
  const shopTap = (fn: (s: GameState) => GameEvent[]) => {
    const events = controller.dispatch(fn)
    scene.play(events)
    feedback.emitAll(cuesFromTap(events))
    queueMetCards(events)
    bump()
  }
  scene.onStationTap = (id) => {
    if (homeOpen.value) return
    if (controller.state.stations[id].level === 0) {
      unlockPrompt.value = id
      return
    }
    shopTap((s) => tapStation(s, id))
  }
  scene.onCustomerTap = (id) => {
    if (!homeOpen.value) shopTap((s) => tapCustomer(s, id))
  }
  // The farm tab swaps the stage to the farm; the shop keeps simulating (and selling) underneath.
  const farm = new FarmScene(app, formatPriceTag, devicePixelRatio)
  effect(() => {
    farm.visible = openTab.value === 'farm'
    scene.visible = !farm.visible
    if (!farm.visible) farmPopover.value = seedTray.value = farmTip.value = null
  })
  /** Runs a farm action that yields events: harvest floats in the scene, plus the harvest cue. */
  const farmHarvest = (fn: (s: GameState) => GameEvent[]) => {
    const events = controller.dispatch(fn)
    farm.play(events)
    feedback.emitAll(cuesFromTap(events))
    bump()
  }
  farm.onGroundTap(() => (seedTray.value = farmTip.value = null))
  farm.onPlotTap((i) => {
    farmTip.value = null
    const s = controller.state
    const plot = s.farm.plots[i]
    if (!plot) {
      seedTray.value = null
      // The slots after the next one are still grass.
      if (i === s.farm.plots.length && !actCue('buy', buyPlot)) feedback.emit('deny')
      return
    }
    seedTray.value = plot.crop === null ? tapEmptyPlot(i) : null
    if (plot.crop === null) return
    // A plant with something on it is collected; one still growing opens its level card.
    if (isRipe(s, i)) harvestOrAsk({ plot: i }, () => farmHarvest((x) => harvest(x, i)))
    else farmPopover.value = { plot: i }
  })
  farm.onPenTap((a) => {
    const s = controller.state
    seedTray.value = farmTip.value = null
    if (s.farm.pens[a].level === 0) {
      if (actCue('feed', (x) => buyAnimal(x, a))) return
      feedback.emit('deny')
      if (!canGrow(s, a)) farmTip.value = { pen: a }
    }
    else if (penReady(s, a)) harvestOrAsk({ pen: a }, () => farmHarvest((x) => collectPen(x, a)))
    else farmPopover.value = { pen: a }
  })
  farm.onObjectTap((id) => {
    seedTray.value = farmTip.value = null
    // The compost heap is only decor since plants level up one by one.
    if (id !== 'compost') farmPopover.value = id
  })

  const fitHud = () => {
    const { w, h } = gameSize()
    document.documentElement.style.setProperty('--ui-zoom', String(uiZoom(w, h)))
    safeInsets.value = measureSafeInsets()
  }
  fitHud()
  // The farm keeps clear of the overlay, which sits inside the safe area.
  effect(() => farm.resize(app.screen.width, app.screen.height, safeInsets.value))
  window.addEventListener('resize', () => {
    fitGameBox()
    // Pixi would only catch up on the next frame; the scenes need the new size now.
    app.resize()
    fitHud()
    scene.resize(app.screen.width, app.screen.height)
    farm.resize(app.screen.width, app.screen.height, safeInsets.value)
  })

  // Dev tools only exist in `npm run dev`; the import is dropped from production builds.
  let devTick: ((dtSec: number) => void) | null = null
  if (import.meta.env.DEV) devTick = (await import('./ui/dev/DevPanel')).mountDevPanel()

  // Set once the cloud save is wired up; stays null for guests without Firebase config.
  let cloud: CloudHooks | null = null

  let syncedState: GameState | null = null
  let adsPrepared = false
  storeBackend?.onUpdate?.(() => void shop?.sync())

  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000
    devTick?.(dt)
    cloud?.tick(dt)
    const before = controller.stepCount
    const events = shopHeld() ? [] : controller.frame(dt)
    scene.play(events)
    farm.play(events)
    if (events.length) {
      feedback.emitAll(cuesFromTick(events, controller.state))
      queueMetCards(events)
    }
    scene.sync(controller.state, getLang())
    scene.update(dt)
    farm.update(dt, controller.state)
    if (controller.stepCount !== before) bump()
    // At launch, and whenever another save replaces the game: give it the perks this store account owns.
    if (shop && controller.state !== syncedState) {
      syncedState = controller.state
      void shop.sync()
    }
    // Consent and tracking questions wait until the tutorial is done and nothing else is open. VIPs never see them.
    if (ads && !adsPrepared && screenClear() && !rewards.free()) {
      adsPrepared = true
      void ads.prepare()
    }
    if (shop && shop.price('starter') && starterOffer.tick(dt, screenClear())) {
      feedback.emit('open')
      starterOfferOpen.value = true
      track('iap_view', { source: 'starter_offer' })
    }
  })

  let offlineShown = false
  effect(() => {
    const open = offlineReward.value !== null
    if (open && !offlineShown && !rewards.free()) track('ad_offered', { placement: 'offline_x2' })
    offlineShown = open
  })

  // Background music follows the screen: the title tune, the farm, or the current location's
  // tune, quieter at night. `version` re-runs this as the game state moves on.
  effect(() => {
    version.value
    const s = controller.state
    setMusicQuiet(isNight(hourOfDay(s.worldTimeSec)))
    const track = trackFor({
      story: storyOpen.value !== null,
      home: homeOpen.value,
      farm: openTab.value === 'farm',
      locationId: LOCATIONS[s.locationIndex].id,
    })
    if (track) playMusic(track)
  })

  // A full-screen ad hides the page too, but the player never left: pay that time without a dialog.
  let hiddenByAd = false
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenByAd = rewards.playing()
      suspendAudio()
      void controller.save()
      cloud?.hidden()
      return
    }
    unlockAudio()
    cloud?.visible()
    void mailbox.refresh(MAIL_STALE_MS)
    // Frames are dropped while hidden; credit that time as offline earnings.
    const r = controller.dispatch((s) => applyOffline(s, Date.now()))
    if (!hiddenByAd) creditOffline(r.earned)
    bump()
  })

  render(h(Hud, {}), document.getElementById('hud')!)

  void mailbox.load()

  // The cloud save loads after Home is up and never blocks play; without config no Firebase code loads.
  if (import.meta.env.VITE_FIREBASE_API_KEY) {
    void (async () => {
      try {
        const [{ initFirebase }, { startCloud }] = await Promise.all([import('./platform/firebase'), import('./cloudBoot')])
        const fb = initFirebase()
        if (fb) cloud = startCloud(fb, controller, { onAdopted: finishTutorial })
      } catch (e) {
        console.warn('cloud save unavailable', e)
      }
    })()
  }
}

void boot()
