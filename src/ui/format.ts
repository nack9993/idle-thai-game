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

/** Like formatCash, but keeps one decimal under ฿10 so small amounts (฿0.7, market −฿0.3) stay visible. */
export function formatCashFine(d: Decimal): string {
  const n = d.toNumber()
  if (n >= 10 || n <= 0) return formatCash(d)
  return `฿${(Math.round(n * 10) / 10).toString()}`
}

/** Seconds left as m:ss, rounded up so a running timer never shows 0:00. */
export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec - 1e-9))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A price for a small sign: "฿1,000", then "฿15K", "฿1.5M". Rounds up, so it never understates the cost. */
export function formatPriceTag(d: Decimal): string {
  if (d.lt(1e4) || d.gte(1e15)) return formatCash(d)
  let n = d.toNumber()
  let tier = Math.floor(Math.log10(n) / 3)
  n = Math.ceil((n / 10 ** (tier * 3)) * 10 - 1e-6) / 10
  if (n >= 1000 && tier < SUFFIXES.length) {
    n /= 1000
    tier++
  }
  return `฿${n}${SUFFIXES[tier - 1]}`
}
