/** Reader settings for dialogue scenes, stored as one JSON value. */
export const VN_PREFS_KEY = 'sfi.vnPrefs'

export interface VnPrefs {
  /** Letters typed per second; 0 shows each line at once. */
  textSpeed: number
  /** Seconds a finished line stays up in Auto before the next one. */
  autoDelaySec: number
  /** 0..1 */
  musicVol: number
  /** 0..1 */
  sfxVol: number
}

export const DEFAULT_VN_PREFS: VnPrefs = { textSpeed: 38, autoDelaySec: 1.8, musicVol: 1, sfxVol: 1 }

export const TEXT_SPEED = { min: 0, max: 90 }
export const AUTO_DELAY = { min: 0.6, max: 5 }

const clamp = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d

/** Stored prefs, each value clamped to its range; anything missing or broken falls back to the default. */
export function parseVnPrefs(raw: string | null): VnPrefs {
  let x: Record<string, unknown> = {}
  try {
    const v = raw ? JSON.parse(raw) : null
    if (v && typeof v === 'object' && !Array.isArray(v)) x = v
  } catch {
    /* fall back to defaults */
  }
  const d = DEFAULT_VN_PREFS
  return {
    textSpeed: clamp(x.textSpeed, TEXT_SPEED.min, TEXT_SPEED.max, d.textSpeed),
    autoDelaySec: clamp(x.autoDelaySec, AUTO_DELAY.min, AUTO_DELAY.max, d.autoDelaySec),
    musicVol: clamp(x.musicVol, 0, 1, d.musicVol),
    sfxVol: clamp(x.sfxVol, 0, 1, d.sfxVol),
  }
}
