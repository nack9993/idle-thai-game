import { describe, expect, it } from 'vitest'
import { createRewardGate } from '../../src/app/rewardGate'
import { AD_DAILY_CAP } from '../../src/core/data'
import { adsLeft, grantPerk } from '../../src/core/perks'
import { createInitialState } from '../../src/core/state'

function setup(ad: () => Promise<boolean>) {
  const s = createInitialState(0)
  let shown = 0
  const gate = createRewardGate({
    state: () => s,
    now: () => 1000,
    showAd: () => {
      shown++
      return ad()
    },
  })
  return { s, gate, shown: () => shown }
}

describe('reward gate', () => {
  it('grants after a watched ad and counts it', async () => {
    const t = setup(async () => true)
    expect(await t.gate.request('visitor')).toBe(true)
    expect(t.shown()).toBe(1)
    expect(adsLeft(t.s, 1000)).toBe(AD_DAILY_CAP - 1)
  })

  it('refuses a skipped ad and does not count it', async () => {
    const t = setup(async () => false)
    expect(await t.gate.request('offline_x2')).toBe(false)
    expect(adsLeft(t.s, 1000)).toBe(AD_DAILY_CAP)
  })

  it('treats a failed ad as refused', async () => {
    const t = setup(async () => {
      throw new Error('no fill')
    })
    expect(await t.gate.request('visitor')).toBe(false)
  })

  it('VIP gets the reward without an ad', async () => {
    const t = setup(async () => true)
    grantPerk(t.s, 'vip')
    expect(t.gate.free()).toBe(true)
    expect(await t.gate.request('visitor')).toBe(true)
    expect(t.shown()).toBe(0)
  })

  it('refuses once the daily cap is reached', async () => {
    const t = setup(async () => true)
    for (let i = 0; i < AD_DAILY_CAP; i++) await t.gate.request('visitor')
    expect(t.gate.available()).toBe(false)
    expect(await t.gate.request('visitor')).toBe(false)
    expect(t.shown()).toBe(AD_DAILY_CAP)
  })

  it('never plays two ads at once', async () => {
    let finish: (ok: boolean) => void = () => {}
    const t = setup(() => new Promise((r) => (finish = r)))
    const first = t.gate.request('visitor')
    expect(await t.gate.request('offline_x2')).toBe(false)
    finish(true)
    expect(await first).toBe(true)
    expect(t.shown()).toBe(1)
  })
})
