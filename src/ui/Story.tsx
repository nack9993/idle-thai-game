import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { feedback } from '../app/feedback'
import {
  cameraAt,
  coverRect,
  FADE_SEC,
  type Fx,
  isTitle,
  nextPos,
  type Scene,
  SCENES,
  sceneSec,
  STORY_START,
  type StoryImage,
  type StoryPos,
} from '../app/story'
import { AUNTIE_SWAP, vendorFrame } from '../art/characters'
import { CAT, CAT_BLINK } from '../art/pixels'
import { setMusicMood, startMusic, stopMusic } from '../platform/music'
import dreamUrl from '../assets/story/dream.webp'
import setbackUrl from '../assets/story/setback.webp'
import togetherUrl from '../assets/story/together.webp'
import logoUrl from '../assets/logo.webp'
import { t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { nameDialog, startPlaying, storyOpen } from './store'

const IMAGES: Record<StoryImage, string> = { dream: dreamUrl, setback: setbackUrl, together: togetherUrl }
/** Must cover `.story.leaving` in hud.css. */
const STORY_EXIT_MS = 520
/** Letters typed per second. */
const TYPE_RATE = 38
/** Art pixels to CSS pixels for the title card's characters. */
const SPRITE_SCALE = 5

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Splits a line into what a reader sees as letters, so Thai vowels and tone marks type with their consonant. */
function letters(s: string): string[] {
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
  return Seg ? Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment) : Array.from(s)
}

/**
 * Ends the story. A new game goes on to naming the shop either way. A replay enters the game
 * from the start button (it says "start your journey"), and goes back to Home when skipped.
 */
function finish(mode: 'new' | 'replay', start = false): void {
  storyOpen.value = null
  if (mode === 'new') nameDialog.value = 'start'
  else if (start) startPlaying()
}

export function Story() {
  const { item: mode, leaving } = usePresence(storyOpen.value, STORY_EXIT_MS)
  if (!mode) return null
  return <StoryPlayer mode={mode} leaving={leaving} />
}

function StoryPlayer({ mode, leaving }: { mode: 'new' | 'replay'; leaving: boolean }) {
  const [pos, setPos] = useState<StoryPos>(STORY_START)
  const [dark, setDark] = useState(false)
  const [typed, setTyped] = useState(0)
  const scene = SCENES[pos.scene]
  const line = pos.line >= 0 ? scene.lines[pos.line] : null
  const text = useMemo(() => (line ? letters(t(line.key)) : []), [line])
  const done = typed >= text.length
  const busy = useRef(false)

  // Music and image loading start with the story; the tune fades as it ends.
  useEffect(() => {
    for (const url of Object.values(IMAGES)) new Image().src = url
    startMusic(SCENES[0].mood)
    return () => stopMusic()
  }, [])
  useEffect(() => setMusicMood(scene.mood), [scene.mood])

  const go = (to: StoryPos | 'end') => {
    if (busy.current || leaving) return
    if (to === 'end') return finish(mode)
    const changesPicture = to.scene !== pos.scene && SCENES[to.scene].image !== scene.image
    if (!changesPicture) {
      setPos(to)
      return
    }
    // Dip to black between pictures.
    busy.current = true
    setDark(true)
    setTimeout(() => {
      setPos(to)
      setDark(false)
      busy.current = false
    }, (FADE_SEC * 1000) / 2)
  }
  const advance = () => go(nextPos(pos))

  // Each beat moves on by itself: the lead-in after its pause, a line after it has been read.
  useEffect(() => {
    if (isTitle(pos) || leaving) return
    const sec = line ? line.sec : scene.leadSec
    const id = setTimeout(advance, sec * 1000)
    return () => clearTimeout(id)
  }, [pos, leaving])

  // Types the line out a letter at a time.
  useEffect(() => {
    setTyped(0)
    if (!text.length) return
    if (reducedMotion()) return setTyped(text.length)
    const id = setInterval(() => setTyped((n) => (n >= text.length ? n : n + 1)), 1000 / TYPE_RATE)
    return () => clearInterval(id)
  }, [text])

  const tap = () => {
    if (isTitle(pos)) return
    if (line && !done) {
      setTyped(text.length)
      return
    }
    feedback.emit('tap')
    advance()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(mode)
      else if ((e.key === 'Enter' || e.key === ' ') && !isTitle(pos)) {
        e.preventDefault()
        tap()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const title = isTitle(pos)
  return (
    <div
      class={`story${title ? ' title' : ''}${leaving ? ' leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('gameTitle')}
      onClick={tap}
    >
      {!title && (
        <>
          <Picture scene={scene} sceneIndex={pos.scene} />
          <div class="story-say" aria-live="polite">
            {line && (
              <p class="story-line" aria-label={t(line.key)}>
                <span aria-hidden="true">{text.slice(0, typed).join('')}</span>
                <span class="story-ghost" aria-hidden="true">
                  {text.slice(typed).join('')}
                </span>
              </p>
            )}
            <span class={`story-next${line && done ? ' on' : ''}`} aria-hidden="true" />
          </div>
        </>
      )}
      {title && <TitleCard onStart={() => finish(mode, true)} />}
      {!title && (
        <button
          class="story-skip"
          onClick={(e) => {
            e.stopPropagation()
            finish(mode)
          }}
        >
          {t('storySkip')} ▸▸
        </button>
      )}
      <div class={`story-dip${dark ? ' on' : ''}`} aria-hidden="true" />
    </div>
  )
}

/** The illustration, panned by the scene's camera, with its little animated touches on top. */
function Picture({ scene, sceneIndex }: { scene: Scene; sceneIndex: number }) {
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const startedAt = performance.now()
    const f = frame.current
    const st = stage.current
    if (!f || !st) return
    let anim: Animation | null = null
    const run = () => {
      const fw = f.clientWidth
      const fh = f.clientHeight
      const base = coverRect(fw, fh, { x: 0, y: 0, zoom: 1 })
      st.style.width = `${base.w}px`
      st.style.height = `${base.h}px`
      const at = (k: number) => {
        const cam = cameraAt(scene, k)
        const r = coverRect(fw, fh, cam)
        return `translate(${r.x}px, ${r.y}px) scale(${cam.zoom})`
      }
      anim?.cancel()
      if (reducedMotion()) {
        st.style.transform = at(0.5)
        return
      }
      const N = 16
      const frames = Array.from({ length: N + 1 }, (_, i) => ({ transform: at(i / N) }))
      anim = st.animate(frames, { duration: sceneSec(scene) * 1000, fill: 'forwards', easing: 'linear' })
      anim.currentTime = performance.now() - startedAt
    }
    run()
    const ro = new ResizeObserver(run)
    ro.observe(f)
    return () => {
      ro.disconnect()
      anim?.cancel()
    }
  }, [sceneIndex])

  return (
    <div class={`story-frame${scene.muted ? ' muted' : ''}`} ref={frame}>
      <div class="story-stage" ref={stage}>
        <img key={scene.image} class="story-img" src={IMAGES[scene.image!]} alt="" draggable={false} />
        {scene.fx.map((fx, i) => (
          <FxView key={`${sceneIndex}-${i}`} fx={fx} />
        ))}
      </div>
    </div>
  )
}

function FxView({ fx }: { fx: Fx }) {
  const style = { left: `${fx.x * 100}%`, top: `${fx.y * 100}%` }
  if (fx.kind === 'steam')
    return (
      <span class="fx-steam" style={style}>
        <i />
        <i />
        <i />
      </span>
    )
  if (fx.kind === 'glow')
    return <span class={`fx-glow ${fx.color ?? 'lamp'}`} style={{ ...style, width: `${fx.size * 100}%` }} />
  return <span class="fx-sparkle" style={{ ...style, animationDelay: `${fx.delay}s` }} />
}

/** Scene 5 over the live shop: the logo, the pair behind their counter with the cat, and the start button. */
function TitleCard({ onStart }: { onStart: () => void }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (reducedMotion()) return
    const id = setInterval(() => setTick((n) => n + 1), 200)
    return () => clearInterval(id)
  }, [])
  const chef = vendorFrame({ anim: 'cheer', frame: tick, mood: 'happy' })
  const partner = vendorFrame({ anim: 'cheer', frame: tick + 2, mood: 'happy', who: 'auntie' })
  const blink = tick % 16 === 15
  return (
    <div class="story-card">
      <div class="story-card-head">
        <img class="story-logo" src={logoUrl} alt={t('gameTitle')} width={960} height={640} draggable={false} />
        <p class="story-sub">{t('storyTitleSub')}</p>
      </div>
      <div class="story-crew">
        <div class="story-crew-row">
          <PixelIcon sprite={chef} scale={SPRITE_SCALE} />
          <PixelIcon sprite={partner} swap={AUNTIE_SWAP} scale={SPRITE_SCALE} />
        </div>
        <div class="story-counter">
          <span class="fx-steam on-counter">
            <i />
            <i />
            <i />
          </span>
        </div>
        <PixelIcon sprite={blink ? CAT_BLINK : CAT} scale={SPRITE_SCALE} class="story-cat" />
      </div>
      <button
        class="btn go story-start"
        onClick={(e) => {
          e.stopPropagation()
          feedback.emit('unlock')
          onStart()
        }}
      >
        <span class="story-start-text">[ {t('storyStart')} ]</span>
      </button>
    </div>
  )
}
