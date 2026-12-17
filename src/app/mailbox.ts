import { claimMail, claimStatus, isRead, markRead, type Gift, type Mail } from '../core/mail'
import type { Decimal } from '../core/decimal'
import type { GameState } from '../core/types'
import type { KeyValueStore } from '../platform/storage'

/** The last mail file that could be read, for playing offline. */
export const MAIL_CACHE_KEY = 'sfi.mail.cache'
/** Coming back to the game looks for new mail when the last look is older than this. */
export const MAIL_STALE_MS = 30 * 60_000
/** Most hours of income one gift may pay, so a typo cannot hand out a fortune. */
export const MAX_GIFT_HOURS = 24

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isText = (x: unknown): x is { th: string; en: string } =>
  isRecord(x) && typeof x.th === 'string' && x.th !== '' && typeof x.en === 'string' && x.en !== ''

function parseGift(x: unknown): Gift {
  if (isRecord(x) && x.type === 'cash' && typeof x.hours === 'number' && x.hours > 0 && x.hours <= MAX_GIFT_HOURS) {
    return { type: 'cash', hours: x.hours }
  }
  return { type: 'unknown' }
}

function parseMail(x: unknown): Mail | null {
  if (!isRecord(x) || typeof x.id !== 'string' || x.id === '') return null
  if (x.kind !== 'event' && x.kind !== 'update') return null
  if (!isText(x.title) || !isText(x.body)) return null
  const from = Date.parse(String(x.from))
  const until = x.until === undefined ? null : Date.parse(String(x.until))
  if (Number.isNaN(from) || Number.isNaN(until)) return null
  if (x.gifts !== undefined && !Array.isArray(x.gifts)) return null
  const pick = (v: { th: string; en: string }) => ({ th: v.th, en: v.en })
  return { id: x.id, kind: x.kind, from, until, title: pick(x.title), body: pick(x.body), gifts: (x.gifts ?? []).map(parseGift) }
}

/** Reads a mail file, skipping letters it cannot read; null when it is not a mail file at all. */
export function parseMails(raw: string): Mail[] | null {
  try {
    const file: unknown = JSON.parse(raw)
    if (!isRecord(file) || !Array.isArray(file.mails)) return null
    const seen = new Set<string>()
    return file.mails.flatMap((x) => {
      const m = parseMail(x)
      if (!m || seen.has(m.id)) return []
      seen.add(m.id)
      return [m]
    })
  } catch {
    return null
  }
}

export interface MailboxDeps {
  /** Read on every use: a cloud save may replace the state. */
  state: () => GameState
  store: KeyValueStore
  /** Downloads the mail file. */
  fetch: () => Promise<string>
  now: () => number
  changed: () => void
  save: () => Promise<void>
}

/** News from the team, the same for every player; what was read and claimed lives in the save. */
export function createMailbox(deps: MailboxDeps) {
  let all: Mail[] = []
  let checkedAt = -Infinity
  let running: Promise<void> | null = null

  async function download(): Promise<void> {
    try {
      const raw = await deps.fetch()
      const mails = parseMails(raw)
      if (!mails) return
      all = mails
      checkedAt = deps.now()
      deps.changed()
      await deps.store.set(MAIL_CACHE_KEY, raw)
    } catch {
      // Offline: keep what we have; the next look tries again.
    }
  }

  /** Looks for new mail unless the last look is younger than `maxAgeMs`. Never rejects. */
  const refresh = (maxAgeMs = 0): Promise<void> => {
    if (running) return running
    if (deps.now() - checkedAt < maxAgeMs) return Promise.resolve()
    running = download().finally(() => (running = null))
    return running
  }

  /** Letters to show now, newest first. */
  const mails = (): Mail[] => {
    const now = deps.now()
    return all.filter((m) => m.from <= now && (m.until === null || now < m.until)).sort((a, b) => b.from - a.from)
  }

  return {
    mails,
    refresh,
    /** Shows the last downloaded mail at once, then looks for new. Never rejects. */
    async load(): Promise<void> {
      const raw = await deps.store.get(MAIL_CACHE_KEY).catch(() => null)
      const cached = raw === null ? null : parseMails(raw)
      if (cached) {
        all = cached
        deps.changed()
      }
      await refresh()
    },
    /** Something is unread, or has a gift that can be taken now. */
    waiting: (): boolean => mails().some((m) => !isRead(deps.state(), m) || claimStatus(deps.state(), m) === 'ready'),
    read(m: Mail): void {
      markRead(deps.state(), m)
      deps.changed()
    },
    /** Takes the gifts and saves at once. Null when they cannot be taken. */
    claim(m: Mail): Decimal | null {
      const cash = claimMail(deps.state(), m)
      if (cash) {
        deps.changed()
        void deps.save()
      }
      return cash
    },
  }
}
