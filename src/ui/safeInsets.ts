import { NO_INSETS, type Insets } from '../render/farmLayout'
import { gameSize } from '../app/viewport'
import { uiZoom } from '../render/layout'

/**
 * Safe-area insets in screen CSS px, read through the HUD's own `--safe-top` / `--safe-bottom`
 * (hud.css), so the scene reserves exactly what the overlay offsets by. Those variables are in
 * HUD units (divided by the zoom), so the result is scaled back up.
 */
export function measureSafeInsets(): Insets {
  const hud = document.getElementById('hud')
  if (!hud) return NO_INSETS
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;padding-top:var(--safe-top);padding-bottom:var(--safe-bottom)'
  hud.appendChild(probe)
  const cs = getComputedStyle(probe)
  const { w, h } = gameSize()
  const z = uiZoom(w, h)
  const insets = { top: (parseFloat(cs.paddingTop) || 0) * z, bottom: (parseFloat(cs.paddingBottom) || 0) * z }
  probe.remove()
  return insets
}
