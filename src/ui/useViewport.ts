import { useEffect, useState } from 'preact/hooks'
import { gameSize } from '../app/viewport'

/** The game box's size (app/viewport.ts), so overlays that follow the scene's layout move with it on resize. */
export function useViewport(): { w: number; h: number } {
  const [size, setSize] = useState(() => gameSize())
  useEffect(() => {
    const on = () => setSize(gameSize())
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return size
}
