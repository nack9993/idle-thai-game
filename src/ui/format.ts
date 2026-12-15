import type { Decimal } from '../core/decimal'

const SUFFIXES = ['K', 'M', 'B', 'T'] as const

/** Floors below 1e6 so the display never overstates what the player can spend. */
export function formatCash(d: Decimal): string {
  if (d.lt(1e6)) return `฿${Math.floor(d.toNumber()).toLocaleString('en-US')}`
  if (d.lt(1e15)) {
    const tier = Math.floor(Math.log10(d.toNumber()) / 3)
    return `฿${(d.toNumber() / 10 ** (tier * 3)).toFixed(2)}${SUFFIXES[tier - 1]}`
  }
  return `฿${d.mantissa.toFixed(2)}e${d.exponent}`
}

/** Seconds left as m:ss, rounded up so a running timer never shows 0:00. */
export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec - 1e-9))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
