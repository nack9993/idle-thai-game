import { useLayoutEffect, useRef } from 'preact/hooks'
import { CHARACTERS } from '../../story/characters'
import { spriteUrl } from '../../story/assets'
import type { Actor } from '../../app/dialogue'
import type { Animation, CharId } from '../../story/types'
import { tx } from './text'
import { reducedMotion } from './useDialogue'

const MOTION: Record<Animation, { frames: Keyframe[]; ms: number }> = {
  hop: { frames: [{ translate: '0 0' }, { translate: '0 -10%' }, { translate: '0 0' }, { translate: '0 -5%' }, { translate: '0 0' }], ms: 520 },
  shake: {
    frames: [{ translate: '0 0' }, { translate: '-5% 0' }, { translate: '5% 0' }, { translate: '-3% 0' }, { translate: '3% 0' }, { translate: '0 0' }],
    ms: 420,
  },
  droop: { frames: [{ translate: '0 0' }, { translate: '0 6%', offset: 0.3 }, { translate: '0 6%', offset: 0.8 }, { translate: '0 0' }], ms: 1600 },
}

/** A line's motion, played on the speaker's portrait. */
export interface Motion {
  anim: Animation
  /** Changes with each line, so the same motion can play twice in a row. */
  key: string
}

/**
 * The dialogue box: nameplate, the speaker's portrait in their current expression, and the line
 * typing out. Letters not typed yet keep their space, so the text never reflows while it types.
 */
export function DialogueBox({
  speaker,
  face,
  motion,
  letters,
  typed,
  done,
}: {
  speaker: CharId | null
  /** The speaker on stage, for their current expression. */
  face: Actor | null
  motion: Motion | null
  letters: readonly string[]
  typed: { value: number }
  done: boolean
}) {
  const def = speaker ? CHARACTERS[speaker] : null
  const url = speaker ? spriteUrl(speaker, face?.expression ?? def!.defaultExpression) : null
  const line = letters.join('')
  const img = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    if (!motion || reducedMotion()) return
    const m = MOTION[motion.anim]
    img.current?.animate(m.frames, { duration: m.ms, easing: 'ease-in-out' })
  }, [motion?.key])

  return (
    <div class={`vn-box${def ? '' : ' narrator'}${url ? '' : ' faceless'}`}>
      {def && <div class="vn-name">{tx(def.name)}</div>}
      {url && (
        <div class="vn-face" aria-hidden="true">
          <img ref={img} class="vn-face-img" src={url} alt="" draggable={false} />
        </div>
      )}
      <p class="vn-text" aria-live="polite" aria-label={line}>
        <Typed letters={letters} typed={typed} />
      </p>
      <span class={`vn-next${done ? ' on' : ''}`} aria-hidden="true" />
    </div>
  )
}

/** Reads the signal itself, so only this re-renders as each letter appears. */
function Typed({ letters, typed }: { letters: readonly string[]; typed: { value: number } }) {
  const n = typed.value
  return (
    <>
      <span aria-hidden="true">{letters.slice(0, n).join('')}</span>
      <span class="vn-ghost" aria-hidden="true">
        {letters.slice(n).join('')}
      </span>
    </>
  )
}
