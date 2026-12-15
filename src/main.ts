import { Application } from 'pixi.js'
import { h, render } from 'preact'
import { GameController } from './app/controller'
import type { CloudHooks } from './cloudBoot'
import { cuesFromTap, cuesFromTick, feedback } from './app/feedback'
import { tapStation } from './core/actions'
import { engageVisitor } from './core/boosts'
import { applyOffline } from './core/offline'
import { HAPTICS_KEY, hapticSink, parseHaptics, setHapticsEnabled } from './platform/haptics'
import { parseSound, setSoundEnabled, SOUND_KEY, soundSink, suspendAudio, unlockAudio } from './platform/sound'
import { localStorageStore } from './platform/storage'
import { uiZoom } from './render/layout'
import { ShopScene } from './render/scene'
import { formatCash } from './ui/format'
import { Hud } from './ui/Hud'
import { LANG_KEY, parseLang, setLang } from './ui/i18n'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jersey-10/400.css'
import './ui/hud.css'
import { bump, creditOffline, homeOpen, isNewGame, moveHintSeen, nameDialog, setController, setStationRect, tutorialStep, unlockPrompt, visitorPrompt } from './ui/store'
import { finishTutorial, MOVE_HINT_KEY, TUTORIAL_KEY } from './ui/Tutorial'
import { loadVnPrefs } from './ui/vn/prefs'
import { parseProgress } from './app/tutorial'

async function boot() {
  const controller = new GameController(localStorageStore, Date.now)
  setController(controller)
  const lang = parseLang(await localStorageStore.get(LANG_KEY))
  setLang(lang)
  document.documentElement.lang = lang
  setHapticsEnabled(parseHaptics(await localStorageStore.get(HAPTICS_KEY)))
  feedback.add(hapticSink)
  setSoundEnabled(parseSound(await localStorageStore.get(SOUND_KEY)))
  feedback.add(soundSink)
  await loadVnPrefs()
  // Audio may only start from a gesture; every tap also wakes a context iOS suspended.
  window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true })
  if (import.meta.env.DEV) feedback.add((cue) => console.debug('[cue]', cue))
  const { offline, isNew } = await controller.load()
  isNewGame.value = isNew
  tutorialStep.value = parseProgress(await localStorageStore.get(TUTORIAL_KEY), isNew)
  moveHintSeen.value = (await localStorageStore.get(MOVE_HINT_KEY)) === '1'
  // Home is up at launch, so this is held until the player taps play.
  creditOffline(offline.earned)

  // Canvas text needs the fonts in memory before the first label is drawn.
  await Promise.all([
    document.fonts.load('700 16px "Chakra Petch"', 'อร่อย'),
    document.fonts.load('600 16px "Chakra Petch"', 'อร่อย'),
    document.fonts.load('16px "Jersey 10"'),
  ])

  const app = new Application()
  await app.init({
    resizeTo: window,
    background: 0x9d968f,
    antialias: false,
    roundPixels: true,
    resolution: devicePixelRatio,
    autoDensity: true,
  })
  document.getElementById('game')!.appendChild(app.canvas)

  const scene = new ShopScene(app, formatCash, devicePixelRatio)
  setStationRect((id) => scene.stationScreenRect(id))
  scene.onSignTap = () => {
    if (!homeOpen.value) nameDialog.value = 'rename'
  }
  scene.onVisitorTap = () => {
    if (homeOpen.value || visitorPrompt.value) return
    if (controller.dispatch(engageVisitor)) {
      visitorPrompt.value = true
      bump()
    }
  }
  scene.onStationTap = (id) => {
    if (homeOpen.value) return
    if (controller.state.stations[id].level === 0) {
      unlockPrompt.value = id
      return
    }
    const events = controller.dispatch((s) => tapStation(s, id))
    scene.play(events)
    feedback.emitAll(cuesFromTap(events))
    bump()
  }
  const fitHud = () => document.documentElement.style.setProperty('--ui-zoom', String(uiZoom(innerWidth, innerHeight)))
  fitHud()
  window.addEventListener('resize', () => {
    fitHud()
    scene.resize(app.screen.width, app.screen.height)
  })

  // Dev tools only exist in `npm run dev`; the import is dropped from production builds.
  let devTick: ((dtSec: number) => void) | null = null
  if (import.meta.env.DEV) devTick = (await import('./ui/dev/DevPanel')).mountDevPanel()

  // Set once the cloud save is wired up; stays null for guests without Firebase config.
  let cloud: CloudHooks | null = null

  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000
    devTick?.(dt)
    cloud?.tick(dt)
    const before = controller.stepCount
    const events = controller.frame(dt)
    scene.play(events)
    if (events.length) feedback.emitAll(cuesFromTick(events, controller.state))
    scene.sync(controller.state)
    scene.update(dt)
    if (controller.stepCount !== before) bump()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      suspendAudio()
      void controller.save()
      cloud?.hidden()
      return
    }
    unlockAudio()
    cloud?.visible()
    // Frames are dropped while hidden; credit that time as offline earnings.
    const r = controller.dispatch((s) => applyOffline(s, Date.now()))
    creditOffline(r.earned)
    bump()
  })

  render(h(Hud, {}), document.getElementById('hud')!)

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
