/** Night tint over the street. Deep blue so the warm lanterns read against it. */
export const NIGHT_COLOR = 0x141a3c
export const NIGHT_MAX_ALPHA = 0.55
/** How fast the shown darkness catches up with the clock, per second. */
export const NIGHT_EASE = 2

export interface NightLook {
  overlayAlpha: number
  /** Multiplier on the lantern glow alpha. */
  glowBoost: number
}

export function nightLook(darkness: number): NightLook {
  const d = Math.min(1, Math.max(0, darkness))
  return { overlayAlpha: d * NIGHT_MAX_ALPHA, glowBoost: 1 + 2 * d }
}

/** Eases the shown darkness toward the target so a jump (e.g. back from offline) fades instead of snapping. */
export function easeDarkness(shown: number, target: number, dtSec: number): number {
  return shown + (target - shown) * Math.min(1, dtSec * NIGHT_EASE)
}
