import { useEffect, useRef, useState } from 'preact/hooks'
import { backgroundArt } from '../../story/assets'
import type { BackgroundId } from '../../story/types'

/**
 * The backdrop, covering the screen. A new backdrop fades in over the last one (the dialogue
 * usually dips to black first, so this mostly matters when it doesn't).
 */
export function BackgroundLayer({ id, muted }: { id: BackgroundId; muted: boolean }) {
  const [shown, setShown] = useState<{ id: BackgroundId; key: number }[]>([{ id, key: 0 }])
  const n = useRef(0)
  useEffect(() => {
    if (shown.at(-1)!.id === id) return
    setShown((s) => [...s.slice(-1), { id, key: ++n.current }])
    const t = setTimeout(() => setShown((s) => s.slice(-1)), 600)
    return () => clearTimeout(t)
  }, [id])
  return (
    <div class={`vn-bg${muted ? ' muted' : ''}`} aria-hidden="true">
      {shown.map((b) => {
        const art = backgroundArt(b.id)
        return <img key={b.key} class={`vn-bg-img${art.fallback ? ' fallback' : ''}`} src={art.url} alt="" draggable={false} />
      })}
    </div>
  )
}
