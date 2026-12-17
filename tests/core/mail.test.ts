import { describe, expect, it } from 'vitest'
import { claimMail, claimStatus, giftCash, isRead, markRead, type Mail } from '../../src/core/mail'
import { checksum, deserialize, serialize } from '../../src/core/save'
import { prestige } from '../../src/core/actions'
import { D } from '../../src/core/decimal'
import { createInitialState } from '../../src/core/state'

const letter = (over: Partial<Mail> = {}): Mail => ({
  id: 'a', kind: 'update', from: 0, until: null, title: { th: 'ก', en: 'a' }, body: { th: 'ก', en: 'a' },
  gifts: [{ type: 'cash', hours: 2 }], ...over,
})
const earning = () => {
  const s = createInitialState(0)
  s.stations['moo-ping'].level = 5
  return s
}

describe('mail gifts', () => {
  it('pay hours of income once', () => {
    const s = earning()
    const before = s.cash
    const due = giftCash(s, letter())
    expect(due.gt(0)).toBe(true)
    expect(claimMail(s, letter())!.eq(due)).toBe(true)
    expect(s.cash.eq(before.add(due))).toBe(true)
    expect(claimStatus(s, letter())).toBe('claimed')
    expect(claimMail(s, letter())).toBeNull()
    expect(s.cash.eq(before.add(due))).toBe(true)
  })
  it('wait while the shop earns nothing', () => {
    const s = createInitialState(0)
    for (const st of Object.values(s.stations)) st.level = 0
    expect(claimStatus(s, letter())).toBe('zero')
    expect(claimMail(s, letter())).toBeNull()
    expect(s.mail.claimed).toEqual([])
  })
  it('wait for an app update when one kind is unknown, even beside cash', () => {
    const s = earning()
    const m = letter({ gifts: [{ type: 'cash', hours: 1 }, { type: 'unknown' }] })
    expect(claimStatus(s, m)).toBe('update')
    expect(claimMail(s, m)).toBeNull()
    expect(s.mail.claimed).toEqual([])
  })
  it('a letter without gifts has nothing to claim', () => {
    expect(claimStatus(earning(), letter({ gifts: [] }))).toBe('none')
  })
})

it('moving the shop does not make gifts claimable again', () => {
  const s = earning()
  claimMail(s, letter())
  s.cash = D(1e12)
  expect(prestige(s, 1000)).toBe(true)
  expect(s.mail.claimed).toEqual(['a'])
})

describe('mail in the save', () => {
  it('read and claimed letters round-trip', () => {
    const s = earning()
    markRead(s, letter())
    markRead(s, letter())
    claimMail(s, letter())
    const back = deserialize(serialize(s))!
    expect(back.mail).toEqual({ read: ['a'], claimed: ['a'] })
    expect(isRead(back, letter())).toBe(true)
  })
  const edited = (fn: (d: Record<string, unknown>) => void) => {
    const { data } = JSON.parse(serialize(earning()))
    fn(data)
    return `{"v":1,"sum":"${checksum(JSON.stringify(data))}","data":${JSON.stringify(data)}}`
  }
  it('a save from before the mailbox loads with nothing read', () => {
    expect(deserialize(edited((d) => delete d.mail))!.mail).toEqual({ read: [], claimed: [] })
  })
  it('rejects a damaged mail record', () => {
    expect(deserialize(edited((d) => (d.mail = { read: [1], claimed: [] })))).toBeNull()
  })
})
