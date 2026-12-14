/**
 * The dialogue manager: which line is up, the typewriter, Auto, and the dip to black when the
 * backdrop changes. The stage itself is computed from the script (src/app/dialogue.ts).
 */
import { useSignal } from '@preact/signals'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { type DialoguePos, letters, lineAt, nextPos, type Stage, stageAt, START } from '../../app/dialogue'
import { feedback } from '../../app/feedback'
import type { Story } from '../../story/types'
import { tx } from './text'
import { vnPrefs } from './prefs'

/** Half the dip to black between backdrops, in ms: out, swap, in. */
export const DIP_MS = 320

export const reducedMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

const samePos = (a: DialoguePos, b: DialoguePos) => a.scene === b.scene && a.line === b.line

export interface Dialogue {
  pos: DialoguePos
  stage: Stage
  /** The current line split into letters, and how many are showing. */
  letters: readonly string[]
  typed: { value: number }
  /** The pause before the line is over and it has started typing. */
  ready: boolean
  /** Every letter is showing. */
  done: boolean
  dark: boolean
  auto: boolean
  setAuto: (on: boolean) => void
  /** Finish the pause or the typing, else go to the next line. */
  tap: () => void
  /** Jump straight to a line (Load). */
  jump: (p: DialoguePos) => void
}

/**
 * Runs `story` from the start. `onEnd` fires after the last line. While `held` (a panel is open)
 * Auto waits.
 */
export function useDialogue(story: Story, onEnd: () => void, held: boolean): Dialogue {
  const [pos, setPos] = useState<DialoguePos>(START)
  const [ready, setReady] = useState(false)
  const [done, setDone] = useState(false)
  const [dark, setDark] = useState(false)
  const [auto, setAuto] = useState(false)
  const typed = useSignal(0)
  const busy = useRef(false)
  const ended = useRef(false)

  const stage = useMemo(() => stageAt(story, pos), [story, pos])
  const line = lineAt(story, pos)!
  const text = useMemo(() => letters(tx(line.text)), [line])

  // A new line: wait out its pause, play its sound, then type it.
  useEffect(() => {
    typed.value = 0
    setReady(false)
    setDone(false)
    const pause = reducedMotion() ? 0 : (line.pauseSec ?? 0) * 1000
    const id = setTimeout(() => setReady(true), pause)
    return () => clearTimeout(id)
  }, [line])

  useEffect(() => {
    if (!ready) return
    if (line.sfx) feedback.emit(line.sfx)
    const rate = vnPrefs.value.textSpeed
    if (!rate || reducedMotion()) {
      typed.value = text.length
      setDone(true)
      return
    }
    const id = setInterval(() => {
      typed.value = Math.min(text.length, typed.value + 1)
      if (typed.value >= text.length) {
        clearInterval(id)
        setDone(true)
      }
    }, 1000 / rate)
    return () => clearInterval(id)
  }, [ready, text])

  const go = (to: DialoguePos | 'end') => {
    if (busy.current || ended.current) return
    if (to === 'end') {
      ended.current = true
      onEnd()
      return
    }
    const from = story.scenes[pos.scene]
    const next = story.scenes[to.scene]
    const dip = stageAt(story, to).background !== stage.background || !!from.muted !== !!next.muted
    if (!dip || reducedMotion()) {
      setPos(to)
      return
    }
    busy.current = true
    setDark(true)
    setTimeout(() => {
      setPos(to)
      setDark(false)
      busy.current = false
    }, DIP_MS)
  }

  const tap = () => {
    if (busy.current) return
    if (!ready) return setReady(true)
    if (!done) {
      typed.value = text.length
      setDone(true)
      return
    }
    feedback.emit('tap')
    go(nextPos(story, pos))
  }

  const jump = (p: DialoguePos) => {
    if (samePos(p, pos)) return
    ended.current = false
    go(p)
  }

  // Auto: a finished line waits its delay, then moves on.
  useEffect(() => {
    if (!auto || !done || held || dark) return
    const id = setTimeout(() => go(nextPos(story, pos)), vnPrefs.value.autoDelaySec * 1000)
    return () => clearTimeout(id)
  }, [auto, done, held, dark, pos])

  return { pos, stage, letters: text, typed, ready, done, dark, auto, setAuto, tap, jump }
}
