/**
 * Visual-novel scenes: backdrop, dialogue box with the speaker's portrait, and the reader's controls.
 * Plays the opening story when `storyOpen` is set; any other story can use `StoryPlayer` the same way.
 */
import { useEffect, useMemo, useState } from 'preact/hooks'
import { historyUpTo, lineAt, parseSave, serializeSave, STORY_SAVE_KEY } from '../../app/dialogue'
import { feedback } from '../../app/feedback'
import { setMusicMood, startMusic, stopMusic } from '../../platform/music'
import { localStorageStore } from '../../platform/storage'
import { allStoryArt } from '../../story/assets'
import { OPENING } from '../../story/opening'
import type { Story } from '../../story/types'
import { type I18nKey, t } from '../i18n'
import { usePresence } from '../motion'
import { nameDialog, startPlaying, storyOpen } from '../store'
import { BackgroundLayer } from './BackgroundLayer'
import { type ControlId, DialogueControls } from './DialogueControls'
import { DialogueBox, type Motion } from './DialogueBox'
import { ConfirmSkip, HistoryPanel, PrefsPanel } from './Panels'
import { TitleCard } from './TitleCard'
import { DIP_MS, useDialogue } from './useDialogue'

/** Must cover `.vn.leaving` in hud.css. */
const EXIT_MS = 520
const TOAST_MS = 1400

/**
 * Ends the opening. A new game goes on to naming the shop either way. A replay enters the game
 * from the start button (it says "start your journey"), and goes back to Home when skipped.
 */
function finish(mode: 'new' | 'replay', start = false): void {
  storyOpen.value = null
  if (mode === 'new') nameDialog.value = 'start'
  else if (start) startPlaying()
}

export function VNPlayer() {
  const { item: mode, leaving } = usePresence(storyOpen.value, EXIT_MS)
  if (!mode) return null
  return <StoryPlayer story={OPENING} leaving={leaving} onDone={(start) => finish(mode, start)} />
}

type Panel = 'log' | 'prefs' | 'skip'

/** `onDone(true)` when the title card's start button ends it, `onDone(false)` when it ends or is skipped. */
export function StoryPlayer({ story, leaving, onDone }: { story: Story; leaving: boolean; onDone: (start: boolean) => void }) {
  const [title, setTitle] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [toast, setToast] = useState<{ key: I18nKey; n: number } | null>(null)
  const d = useDialogue(story, () => (story.end === 'title' ? setTitle(true) : onDone(false)), panel !== null || leaving || title)
  const scene = story.scenes[d.pos.scene]
  const line = lineAt(story, d.pos)!

  // Art loads and the tune starts with the story; the tune fades as it ends.
  useEffect(() => {
    for (const url of allStoryArt()) new Image().src = url
    startMusic(story.scenes[0].mood ?? 'warm')
    return () => stopMusic()
  }, [])
  useEffect(() => setMusicMood(scene.mood ?? 'warm'), [scene.mood])

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), TOAST_MS)
    return () => clearTimeout(id)
  }, [toast])
  const say = (key: I18nKey) => setToast({ key, n: (toast?.n ?? 0) + 1 })

  const pick = async (id: ControlId) => {
    feedback.emit('tap')
    if (id === 'auto') return d.setAuto(!d.auto)
    if (id === 'log' || id === 'prefs' || id === 'skip') return setPanel(id)
    if (id === 'save') {
      await localStorageStore.set(STORY_SAVE_KEY, serializeSave(story.id, d.pos))
      return say('vnSaved')
    }
    const p = parseSave(await localStorageStore.get(STORY_SAVE_KEY), story)
    if (!p) return say('vnNoSave')
    d.jump(p)
    say('vnLoaded')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (panel) setPanel(null)
        else if (!title) setPanel('skip')
      } else if ((e.key === 'Enter' || e.key === ' ') && !panel && !title) {
        e.preventDefault()
        d.tap()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const motion = useMemo<Motion | null>(
    () => (d.ready && line.animation && line.speaker ? { anim: line.animation, key: `${d.pos.scene}-${d.pos.line}` } : null),
    [d.ready, line],
  )

  if (title)
    return (
      <div class={`story title${leaving ? ' leaving' : ''}`} role="dialog" aria-modal="true" aria-label={t('gameTitle')}>
        <TitleCard onStart={() => onDone(true)} />
      </div>
    )

  const face = d.stage.actors.find((a) => a.id === line.speaker) ?? null
  return (
    <div
      class={`vn${leaving ? ' leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('gameTitle')}
      style={{ '--vn-dip-ms': `${DIP_MS}ms` }}
      onClick={() => !panel && d.tap()}
    >
      <BackgroundLayer id={d.stage.background} muted={!!scene.muted} />
      <div class="vn-bottom">
        <DialogueBox speaker={line.speaker} face={face} motion={motion} letters={d.ready ? d.letters : []} typed={d.typed} done={d.done} />
        <DialogueControls auto={d.auto} onPick={(id) => void pick(id)} />
      </div>
      {toast && (
        <div key={toast.n} class="vn-toast" role="status">
          {t(toast.key)}
        </div>
      )}
      {panel === 'log' && <HistoryPanel entries={historyUpTo(story, d.pos)} onClose={() => setPanel(null)} />}
      {panel === 'prefs' && <PrefsPanel onClose={() => setPanel(null)} />}
      {panel === 'skip' && <ConfirmSkip onSkip={() => onDone(false)} onClose={() => setPanel(null)} />}
      <div class={`vn-dip${d.dark ? ' on' : ''}`} aria-hidden="true" />
    </div>
  )
}
