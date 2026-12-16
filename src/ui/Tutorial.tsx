import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { advance, STEPS, type Step, type Target, TUTORIAL_DONE, viewFor } from '../app/tutorial'
import { HAND } from '../art/pixels'
import { dishFor } from '../core/data'
import { uiZoom } from '../render/layout'
import { track } from '../platform/analytics'
import { localStorageStore } from '../platform/storage'
import { formatCash } from './format'
import { getLang, type I18nKey, t } from './i18n'
import { PixelIcon } from './PixelIcon'
import {
  controller,
  giftShopOpen,
  mapOpen,
  moveHintSeen,
  offlineReward,
  shopNotice,
  starterOfferOpen,
  stationRect,
  tutorialStep,
  unlockPrompt,
  version,
} from './store'

export const TUTORIAL_KEY = 'sfi.tutorial'
export const MOVE_HINT_KEY = 'sfi.tutorial.move'

/** Bubble text while the step can be done now, and the tail of its "save ฿X more…" goal line. */
const TEXT: Record<Step['id'], { point: I18nKey; goal?: I18nKey }> = {
  cook: { point: 'tutCook' },
  serve: { point: 'tutServe' },
  level: { point: 'tutLevel', goal: 'tutLevelGoal' },
  chef: { point: 'tutChef', goal: 'tutChefGoal' },
  unlock: { point: 'tutUnlock', goal: 'tutUnlockGoal' },
  farm: { point: 'tutFarm' },
}

/** Keeps the bubble this far from the screen edges (CSS px). */
const EDGE = 12
/** A target closer to the top than this has no room for the hand and bubble above it, so they go below. */
const ROOM_ABOVE = 120

function setProgress(n: number): void {
  tutorialStep.value = n
  void localStorageStore.set(TUTORIAL_KEY, String(n))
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

/** The first candidate that is on screen right now. */
function findTarget(targets: readonly Target[]): DOMRect | null {
  for (const tg of targets) {
    if ('station' in tg) {
      const r = stationRect(tg.station)
      if (r) return r
      continue
    }
    const el = document.querySelector(`[data-tut="${tg.dom}"]`)
    if (!el) continue
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return r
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

  const targets: readonly Target[] | null =
    view?.kind === 'point' ? view.step.targets : view?.kind === 'move' ? [{ dom: 'move' }] : null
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
      const r = findTarget(targets)
      if (el && b) {
        el.style.visibility = r ? 'visible' : 'hidden'
        if (r) {
          // Target rects are in screen pixels; the HUD is scaled by its zoom, so convert into its own.
          const z = uiZoom(innerWidth, innerHeight)
          const x = Math.round((r.left + r.width / 2) / z)
          const below = r.top / z < ROOM_ABOVE
          el.classList.toggle('below', below)
          el.style.transform = `translate(${x}px, ${Math.round(below ? r.bottom / z - 6 : r.top / z + 6)}px)`
          const w = b.offsetWidth
          const left = Math.min(Math.max(EDGE - x, -w / 2), innerWidth / z - EDGE - x - w)
          b.style.left = `${Math.round(left)}px`
        }
      }
      raf = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(raf)
  }, [targetKey])

  if (!view || offlineReward.value || mapOpen.value || giftShopOpen.value || starterOfferOpen.value || shopNotice.value) return null
  // A modal covers the cart; only the unlock step points into it.
  if (unlockPrompt.value && !(view.kind === 'point' && view.step.id === 'unlock')) return null

  const skip = () => {
    if (view.kind === 'move') return markMoveSeen()
    track('tutorial_skip', { step: view.step.id })
    setProgress(TUTORIAL_DONE)
  }
  const skipBtn = (
    <button class="tut-skip" onClick={skip}>
      {t('tutSkip')}
    </button>
  )

  let text: string
  if (view.kind === 'move') text = t('tutMove')
  else {
    const d = dishFor(s.locationIndex, view.step.dish)
    const fill = (k: I18nKey) => t(k).replace('{dish}', getLang() === 'th' ? d.nameTh : d.nameEn)
    const keys = TEXT[view.step.id]
    if (view.kind === 'point') text = fill(keys.point)
    else if (view.kind === 'wait') text = t('tutServeWait')
    else text = `${t('tutNeed')} ${formatCash(view.need)} ${fill(keys.goal ?? keys.point)}`
  }

  // Waiting or saving up: a goal line where the old hint sat, no hand.
  // Keyed apart from the pointer, so the pointer's inline transform never carries over.
  if (!targets)
    return (
      <div key="goal" class="hint tut-goal" role="status">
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
