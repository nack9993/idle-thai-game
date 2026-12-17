import { describe, expect, it, vi } from 'vitest'
import { createMailbox, MAIL_CACHE_KEY, MAIL_STALE_MS, parseMails } from '../../src/app/mailbox'
import { createInitialState } from '../../src/core/state'
import { createMemoryStore } from '../../src/platform/storage'

const raw = (id: string, over: object = {}) => ({
  id, kind: 'event', from: '2027-01-01T00:00:00Z', title: { th: 'ก', en: 'a' }, body: { th: 'ก', en: 'a' }, ...over,
})
const file = (...mails: unknown[]) => JSON.stringify({ v: 1, mails })
const JAN10 = Date.parse('2027-01-10T00:00:00Z')

function setup(fetch: () => Promise<string>, store = createMemoryStore()) {
  let state = createInitialState(0)
  state.stations['moo-ping'].level = 5
  let now = JAN10
  const save = vi.fn(async () => {})
  const box = createMailbox({ state: () => state, store, fetch, now: () => now, changed: () => {}, save })
  return { box, store, save, setNow: (n: number) => (now = n), swap: (s: typeof state) => (state = s), state: () => state }
}

describe('parseMails', () => {
  it('skips broken and repeated letters, keeps the rest', () => {
    const out = parseMails(file(raw('ok'), raw('ok'), raw('x', { from: 'soon' }), raw('y', { title: { th: 'ก' } }), raw('z', { until: 'x' }), null, raw('k', { kind: '?' })))
    expect(out!.map((m) => m.id)).toEqual(['ok'])
  })
  it('marks unknown or absurd gifts as unknown', () => {
    const [m] = parseMails(file(raw('a', { gifts: [{ type: 'cash', hours: 2 }, { type: 'item', item: 'fan' }, { type: 'cash', hours: 999 }] })))!
    expect(m.gifts).toEqual([{ type: 'cash', hours: 2 }, { type: 'unknown' }, { type: 'unknown' }])
  })
  it('is null for something that is not a mail file', () => {
    expect(parseMails('<html>')).toBeNull()
    expect(parseMails('{}')).toBeNull()
  })
})

describe('mailbox', () => {
  it('shows only letters in their dates, newest first', async () => {
    const { box, setNow } = setup(async () => file(
      raw('old'), raw('new', { from: '2027-01-05T00:00:00Z' }),
      raw('over', { until: '2027-01-10T00:00:00Z' }), raw('later', { from: '2027-02-01T00:00:00Z' })))
    await box.load()
    expect(box.mails().map((m) => m.id)).toEqual(['new', 'old'])
    setNow(Date.parse('2027-02-01T00:00:00Z'))
    expect(box.mails().map((m) => m.id)).toEqual(['later', 'new', 'old'])
  })
  it('waits until everything is read and claimed, and saves a claim', async () => {
    const { box, save } = setup(async () => file(raw('a', { gifts: [{ type: 'cash', hours: 1 }] })))
    expect(box.waiting()).toBe(false)
    await box.load()
    const [m] = box.mails()
    box.read(m)
    expect(box.waiting()).toBe(true)
    expect(box.claim(m)!.gt(0)).toBe(true)
    expect(save).toHaveBeenCalledOnce()
    expect(box.waiting()).toBe(false)
    expect(box.claim(m)).toBeNull()
  })
  it('uses the last download when offline or served something else', async () => {
    const store = createMemoryStore()
    await store.set(MAIL_CACHE_KEY, file(raw('kept')))
    for (const fetch of [async () => Promise.reject(new Error('offline')), async () => '<html>']) {
      const { box } = setup(fetch, store)
      await box.load()
      expect(box.mails().map((m) => m.id)).toEqual(['kept'])
    }
    expect(await store.get(MAIL_CACHE_KEY)).toBe(file(raw('kept')))
  })
  it('looks again only when stale, one download at a time', async () => {
    const fetch = vi.fn(async () => file(raw('a')))
    const { box, setNow } = setup(fetch)
    await Promise.all([box.refresh(), box.refresh()])
    expect(fetch).toHaveBeenCalledTimes(1)
    await box.refresh(MAIL_STALE_MS)
    expect(fetch).toHaveBeenCalledTimes(1)
    setNow(JAN10 + MAIL_STALE_MS)
    await box.refresh(MAIL_STALE_MS)
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('follows the save when another one replaces it', async () => {
    const { box, swap } = setup(async () => file(raw('a')))
    await box.load()
    box.read(box.mails()[0])
    expect(box.waiting()).toBe(false)
    swap(createInitialState(0))
    expect(box.waiting()).toBe(true)
  })
})
