import { D, type Decimal } from './decimal'
import { grantTimeWarp, timeWarpCash } from './perks'
import type { GameState } from './types'

/** Something attached to a letter. `unknown` is a kind only a newer app can hand out. */
export type Gift = { type: 'cash'; hours: number } | { type: 'unknown' }

export interface Mail {
  id: string
  kind: 'event' | 'update'
  /** Shown from this time (epoch ms) until `until`; null never ends. */
  from: number
  until: number | null
  title: { th: string; en: string }
  body: { th: string; en: string }
  gifts: Gift[]
}

/**
 * Whether a letter's gifts can be taken: `zero` while the shop earns nothing (the gift would be
 * worth nothing), `update` when this app does not know one of them. Both keep the gift waiting.
 */
export type ClaimStatus = 'none' | 'claimed' | 'update' | 'zero' | 'ready'

/** Cash the letter's gifts would pay now. */
export function giftCash(s: GameState, mail: Mail): Decimal {
  return mail.gifts.reduce((sum, g) => (g.type === 'cash' ? sum.add(timeWarpCash(s, g.hours)) : sum), D(0))
}

export function claimStatus(s: GameState, mail: Mail): ClaimStatus {
  if (mail.gifts.length === 0) return 'none'
  if (s.mail.claimed.includes(mail.id)) return 'claimed'
  if (mail.gifts.some((g) => g.type === 'unknown')) return 'update'
  return giftCash(s, mail).gt(0) ? 'ready' : 'zero'
}

/** Takes all of a letter's gifts, once. Returns the cash paid, or null when they cannot be taken. */
export function claimMail(s: GameState, mail: Mail): Decimal | null {
  if (claimStatus(s, mail) !== 'ready') return null
  s.mail.claimed.push(mail.id)
  return mail.gifts.reduce((sum, g) => (g.type === 'cash' ? sum.add(grantTimeWarp(s, g.hours)) : sum), D(0))
}

export function isRead(s: GameState, mail: Mail): boolean {
  return s.mail.read.includes(mail.id)
}

export function markRead(s: GameState, mail: Mail): void {
  if (!isRead(s, mail)) s.mail.read.push(mail.id)
}
