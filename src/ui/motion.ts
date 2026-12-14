import { useEffect, useRef, useState } from 'preact/hooks'

/** Exit duration in ms; must cover the longest `*-out` animation in hud.css. */
export const EXIT_MS = 180

/**
 * Keeps the last non-null value mounted for `ms` after it turns null, so the
 * element can play an exit animation instead of vanishing.
 */
export function usePresence<T>(value: T | null, ms = EXIT_MS): { item: T | null; leaving: boolean } {
  const last = useRef<T | null>(value)
  if (value != null) last.current = value
  const [, rerender] = useState(0)
  useEffect(() => {
    if (value != null || last.current == null) return
    const id = setTimeout(() => {
      last.current = null
      rerender((n) => n + 1)
    }, ms)
    return () => clearTimeout(id)
  }, [value, ms])
  const item = value ?? last.current
  return { item, leaving: value == null && item != null }
}
