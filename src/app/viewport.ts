/**
 * The box the game is drawn in. On a phone or tablet it is the whole window. In a desktop browser
 * a wide window would stretch the street and push the HUD's corners far apart, so the game keeps
 * to a centred column as wide as an upright iPad, with dark bars at the sides.
 */

/** Widest the game is drawn on a desktop, in CSS px: an iPad held upright. */
export const DESKTOP_MAX_W = 820

/** No touch screen: a desktop or laptop browser. */
function isDesktop(): boolean {
  return navigator.maxTouchPoints === 0
}

/** The game box in CSS px: its size and how far in from the window's left edge it starts. */
export function gameSize(): { w: number; h: number; left: number } {
  const w = isDesktop() ? Math.min(innerWidth, DESKTOP_MAX_W) : innerWidth
  return { w, h: innerHeight, left: Math.floor((innerWidth - w) / 2) }
}

/** Publishes the box to CSS (`--game-w`, `--game-left`; hud.css places #game and #hud with them). */
export function fitGameBox(): void {
  const { w, left } = gameSize()
  const root = document.documentElement
  root.style.setProperty('--game-w', `${w}px`)
  root.style.setProperty('--game-left', `${left}px`)
  root.classList.toggle('boxed', w < innerWidth)
}
