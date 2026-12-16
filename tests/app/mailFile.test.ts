import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAX_GIFT_HOURS, parseMails } from '../../src/app/mailbox'

/** Guards what `npm run mail:send` sends: the game skips a broken letter silently, so catch it here. */
const raw = readFileSync('site/mail.json', 'utf8')
const letters = JSON.parse(raw).mails as Record<string, unknown>[]
const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/

describe('site/mail.json', () => {
  it('has only letters the game can read, with unique ids', () => {
    expect(parseMails(raw)!.map((m) => m.id)).toEqual(letters.map((m) => m.id))
  })
  it.each(letters.map((m) => [m.id, m] as const))('%s has dates with a time zone, text in both languages and known gifts', (_, m) => {
    expect(m.from).toMatch(ZONED)
    if (m.until !== undefined) {
      expect(m.until).toMatch(ZONED)
      expect(Date.parse(m.until as string)).toBeGreaterThan(Date.parse(m.from as string))
    }
    for (const text of [m.title, m.body] as { th: string; en: string }[]) {
      expect(text.th.trim()).not.toBe('')
      expect(text.en.trim()).not.toBe('')
    }
    for (const g of (m.gifts ?? []) as { type: string; hours: number }[]) {
      expect(g.type).toBe('cash')
      expect(g.hours).toBeGreaterThanOrEqual(1)
      expect(g.hours).toBeLessThanOrEqual(MAX_GIFT_HOURS)
    }
  })
})
