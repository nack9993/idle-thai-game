import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { advance, type FarmSpot, leavesFarm, serializeProgress, STEPS, type Step, type Target, TUTORIAL_DONE, viewFor } from '../app/tutorial'
import { HAND } from '../art/pixels'
import { dishFor, MARKET_SHARE, pensFor } from '../core/data'
import { canGrow, isRipe, plotPlant } from '../core/farm'
import type { GameState } from '../core/types'
import { farmLayout } from '../render/farmLayout'
import { uiZoom } from '../render/layout'
import { gameSize } from '../app/viewport'
import { track } from '../platform/analytics'
import { localStorageStore } from '../platform/storage'
import { formatCash } from './format'
import { getLang, type I18nKey, t } from './i18n'
import { PixelIcon } from './PixelIcon'
import {
  controller,
  farmPopover,
  giftShopOpen,
  mapOpen,
  moveHintSeen,
  offlineReward,
  openTab,
  safeInsets,
  seedTray,
  shopNotice,
  starterOfferOpen,
  stationRect,
  tutorialStep,
  harvestPrompt,
  unlockPrompt,
  version,
} from './store'

export const TUTORIAL_KEY = 'sfi.tutorial'
export const MOVE_HINT_KEY = 'sfi.tutorial.move'

/** Bubble text while the step can be done now (`farm`: once on the farm), and the tail of its "save ฿X more…" goal line. */
const TEXT: Record<Step['id'], { point: I18nKey; farm?: I18nKey; goal?: I18nKey }> = {
  cook: { point: 'tutCook' },
  serve: { point: 'tutServe' },
  level: { point: 'tutLevel', goal: 'tutLevelGoal' },
  pantry: { point: 'tutPantryGo' },
  chef: { point: 'tutChef', farm: 'tutBack', goal: 'tutChefGoal' },
  unlock: { point: 'tutUnlock', goal: 'tutUnlockGoal' },
  farm: { point: 'tutFarm', farm: 'tutFeed' },
  sow: { point: 'tutSowGo', farm: 'tutSow' },
  harvest: { point: 'tutHarvestGo', farm: 'tutHarvest' },
}

/** Keeps the bubble this far from the screen edges (CSS px). */
const EDGE = 12
/** A target closer to the top than this has no room for the hand and bubble above it, so they go below. */
const ROOM_ABOVE = 120

/** Whether plot `i` is empty and its plant can be bought now. */
function canBuyHere(s: GameState, i: number): boolean {
  const plant = plotPlant(s, i)
  return s.farm.plots[i]?.crop === null && plant !== null && canGrow(s, plant)
}

function setProgress(n: number): void {
  tutorialStep.value = n
  void localStorageStore.set(TUTORIAL_KEY, serializeProgress(n))
}

function markMoveSeen(): void {
  moveHintSeen.value = true
  void localStorageStore.set(MOVE_HINT_KEY, '1')
}

/** Ends the tutorial, e.g. when a progressed save replaced a new game. */
export function finishTutorial(): void {
  if (tutorialStep.value < TUTORIAL_DONE) setProgress(TUTORIAL_DONE)
}

/** Starts the tutorial over, e.g. for a new game. */
export function restartTutorial(): void {
  setProgress(0)
  moveHintSeen.value = false
  void localStorageStore.set(MOVE_HINT_KEY, '')
}

/** Where the hand goes; `below` puts it under the target, pointing up. */
interface Spot { rect: DOMRect; below?: boolean }

/** Where a farm spot is on screen; null when no such spot is free. */
function farmSpot(spot: FarmSpot): Spot | null {
  const s = controller().state
  const pens = pensFor(s.locationIndex)
  const { w, h } = gameSize()
  const L = farmLayout(w, h, safeInsets.value, pens)
  if (spot === 'pen') {
    const a = pens.find((id) => s.farm.pens[id].level === 0 && canGrow(s, id))
    const r = a && L.pens[a]
    // Its lower half, so the fingertip lands in the middle of the pen.
    return r ? { rect: new DOMRect(r.x, r.y + r.h / 2, r.w, r.h / 2) } : null
  }
  const r = L.plots[s.farm.plots.findIndex((p, i) => (spot === 'ripe-plot' ? isRipe(s, i) : p.crop === null && canBuyHere(s, i)))]
  // From below, so the hand and bubble never cover the crop.
  return r ? { rect: new DOMRect(r.x, r.y, r.w, r.h), below: true } : null
}

/** The first candidate that is on screen right now. */
function findTarget(targets: readonly Target[]): Spot | null {
  const onFarm = openTab.value === 'farm'
  for (const tg of targets) {
    // The farm hides the cart.
    if (onFarm ? 'station' in tg : 'farm' in tg) continue
    if ('farm' in tg) {
      const spot = farmSpot(tg.farm)
      if (spot) return spot
      continue
    }
    if ('station' in tg) {
      const rect = stationRect(tg.station)
      if (rect) return { rect }
      continue
    }
    const el = document.querySelector(`[data-tut="${tg.dom}"]`)
    if (!el) continue
    // DOM rects are window coordinates; scene rects are the game box's, which may sit inset on a desktop.
    const rect = el.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) return { rect: new DOMRect(rect.x - gameSize().left, rect.y, rect.width, rect.height) }
  }
  return null
}

/** A pixel hand that points at what to tap next, with a short bubble beside it. */
export function Tutorial() {
  void version.value
  const s = controller().state
  const progress = tutorialStep.value
  const next = advance(progress, s)
  const view = viewFor(next, s, moveHintSeen.value)

  useEffect(() => {
    if (next === progress) return
    setProgress(next)
    for (const step of STEPS.slice(progress, next)) track('tutorial_step', { step: step.id })
    if (next === TUTORIAL_DONE) track('tutorial_done', {})
    feedback.emit('unlock')
  }, [next, progress])

  useEffect(() => {
    if (view?.kind === 'move' && mapOpen.value) markMoveSeen()
  })

  // The pantry step ends once the pantry was opened and left again, however it was closed.
  const atPantry = view?.kind === 'point' && view.step.id === 'pantry'
  const reading = atPantry && openTab.value === 'pantry'
  const wasReading = useRef(false)
  useEffect(() => {
    const left = atPantry && wasReading.current && !reading
    wasReading.current = reading
    if (!left) return
    setProgress(next + 1)
    track('tutorial_step', { step: 'pantry' })
    feedback.emit('unlock')
  }, [atPantry, reading])

  const onFarm = openTab.value === 'farm'
  const leaving = onFarm && leavesFarm(view)
  const targets: readonly Target[] | null = leaving
    ? [{ dom: 'leave-farm' }]
    : view?.kind === 'point' ? view.step.targets : view?.kind === 'move' ? [{ dom: 'move' }] : null
  const targetKey = targets ? JSON.stringify(targets) : ''
  const root = useRef<HTMLDivElement>(null)
  const bubble = useRef<HTMLDivElement>(null)

  // Panels slide and the cart moves on resize, so follow the target every frame while pointing.
  useLayoutEffect(() => {
    if (!targets) return
    let raf = 0
    const place = () => {
      const el = root.current
      const b = bubble.current
      const spot = findTarget(targets)
      const r = spot?.rect
      if (el && b) {
        el.style.visibility = r ? 'visible' : 'hidden'
        if (r) {
          // Target rects are in screen pixels; the HUD is scaled by its zoom, so convert into its own.
          const box = gameSize()
          const z = uiZoom(box.w, box.h)
          const x = Math.round((r.left + r.width / 2) / z)
          const below = spot?.below || r.top / z < ROOM_ABOVE
          el.classList.toggle('below', below)
          el.style.transform = `translate(${x}px, ${Math.round(below ? r.bottom / z - 6 : r.top / z + 6)}px)`
          const w = b.offsetWidth
          const left = Math.min(Math.max(EDGE - x, -w / 2), box.w / z - EDGE - x - w)
          b.style.left = `${Math.round(left)}px`
        }
      }
      raf = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(raf)
  }, [targetKey])

  if (!view || offlineReward.value || mapOpen.value || giftShopOpen.value || starterOfferOpen.value || shopNotice.value) return null
  if (farmPopover.value || harvestPrompt.value) return null
  // A modal covers the cart; only the unlock step points into it.
  if (unlockPrompt.value && !(view.kind === 'point' && view.step.id === 'unlock')) return null

  const skip = () => {
    if (view.kind === 'move') return markMoveSeen()
    track('tutorial_skip', { step: view.step.id })
    setProgress(TUTORIAL_DONE)
  }
  const skipBtn = (
    <button class="tut-skip" onClick={reading ? () => (openTab.value = null) : skip}>
      {t(reading ? 'tutGotIt' : 'tutSkip')}
    </button>
  )

  let text: string
  if (view.kind === 'move') text = t('tutMove')
  else if (reading) text = t('tutPantry').replace('{n}', String(Math.round(MARKET_SHARE * 100)))
  else {
    const d = dishFor(s.locationIndex, view.step.dish)
    const fill = (k: I18nKey) => t(k).replace('{dish}', getLang() === 'th' ? d.nameTh : d.nameEn)
    const keys = TEXT[view.step.id]
    if (view.kind === 'point' || leaving) {
      if (onFarm && view.step.id === 'sow' && seedTray.value) text = t('tutSeed')
      else text = fill((onFarm && keys.farm) || keys.point)
    } else if (view.kind === 'wait') text = view.sec === undefined ? t('tutServeWait') : t('tutGrowWait').replace('{n}', String(view.sec))
    else text = `${t('tutNeed')} ${formatCash(view.need)} ${fill(keys.goal ?? keys.point)}`
  }

  // Waiting or saving up: a goal line where the old hint sat, no hand.
  // Keyed apart from the pointer, so the pointer's inline transform never carries over.
  if (!targets)
    return (
      <div key="goal" class={`hint tut-goal${onFarm ? ' on-farm' : ''}${onFarm && seedTray.value ? ' over-tray' : ''}`} role="status">
        {text}
        {skipBtn}
      </div>
    )

  return (
    <div key="point" class="tut" ref={root} role="status">
      <div class="tut-bubble" ref={bubble}>
        {text}
        {skipBtn}
      </div>
      <div class="tut-hand">
        <PixelIcon sprite={HAND} scale={3} />
      </div>
    </div>
  )
}
