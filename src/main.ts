import { Application } from 'pixi.js'
import { h, render } from 'preact'
import { GameController } from './app/controller'
import { tapStation } from './core/actions'
import { applyOffline } from './core/offline'
import { localStorageStore } from './platform/storage'
import { ShopScene } from './render/scene'
import { formatCash } from './ui/format'
import { Hud } from './ui/Hud'
import './ui/hud.css'
import { bump, offlineReward, setController } from './ui/store'

async function boot() {
  const controller = new GameController(localStorageStore, Date.now)
  setController(controller)
  const { offline } = await controller.load()
  if (offline.earned.gt(0)) offlineReward.value = offline.earned

  const app = new Application()
  await app.init({ resizeTo: window, background: 0xf7e3c0, antialias: true, resolution: devicePixelRatio, autoDensity: true })
  document.getElementById('game')!.appendChild(app.canvas)

  const scene = new ShopScene(app, formatCash)
  scene.onStationTap = (id) => {
    scene.play(controller.dispatch((s) => tapStation(s, id)))
    bump()
  }
  window.addEventListener('resize', () => scene.resize(app.screen.width, app.screen.height))

  app.ticker.add((ticker) => {
    const dt = ticker.deltaMS / 1000
    const before = controller.stepCount
    const events = controller.frame(dt)
    scene.play(events)
    scene.sync(controller.state)
    scene.update(dt)
    if (controller.stepCount !== before) bump()
  })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      void controller.save()
      return
    }
    // Frames are dropped while hidden; credit that time as offline earnings.
    const r = controller.dispatch((s) => applyOffline(s, Date.now()))
    if (r.earned.gt(0)) offlineReward.value = r.earned
    bump()
  })

  render(h(Hud, {}), document.getElementById('hud')!)
}

void boot()
