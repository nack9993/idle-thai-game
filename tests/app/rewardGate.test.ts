import { describe, expect, it } from 'vitest'
import { type AdOutcome, createRewardGate } from '../../src/app/rewardGate'
import { AD_DAILY_CAP } from '../../src/core/data'
import { adsLeft, grantPerk } from '../../src/core/perks'
import { createInitialState } from '../../src/core/state'

function setup(ad: () => Promise<AdOutcome>) {
  const s = createInitialState(0)
  let shown = 0
  const results: string[] = []
  const gate = createRewardGate({
    state: () => s,
    now: () => 1000,
    onResult: (placement, outcome) => results.push(`${placement}:${outcome}`),
    showAd: () => {
      shown++
      return ad()
    },
  })
  return { s, gate, results, shown: () => shown }
}

describe('reward gate', () => {
  it('grants after a watched ad and counts it', async () => {
    const t = setup(async () => 'earned')
    expect(await t.gate.request('visitor')).toBe('earned')
    expect(t.shown()).toBe(1)
    expect(adsLeft(t.s, 1000)).toBe(AD_DAILY_CAP - 1)
  })

  it('refuses a skipped ad and does not count it', async () => {
    const t = setup(async () => 'skipped')
    expect(await t.gate.request('offline_x2')).toBe('skipped')
    expect(adsLeft(t.s, 1000)).toBe(AD_DAILY_CAP)
  })

  it('reports a failed ad as unavailable and does not count it', async () => {
    const t = setup(async () => {
      throw new Error('no fill')
    })
    expect(await t.gate.request('visitor')).toBe('unavailable')
    expect(adsLeft(t.s, 1000)).toBe(AD_DAILY_CAP)
  })

  it('VIP gets the reward without an ad', async () => {
    const t = setup(async () => 'earned')
    grantPerk(t.s, 'vip')
    expect(t.gate.free()).toBe(true)
    expect(await t.gate.request('visitor')).toBe('earned')
    expect(t.shown()).toBe(0)
  })

  it('refuses once the daily cap is reached', async () => {
    const t = setup(async () => 'earned')
    for (let i = 0; i < AD_DAILY_CAP; i++) await t.gate.request('visitor')
    expect(t.gate.available()).toBe(false)
    expect(await t.gate.request('visitor')).toBe('unavailable')
    expect(t.shown()).toBe(AD_DAILY_CAP)
  })

  it('never plays two ads at once', async () => {
    let finish: (o: AdOutcome) => void = () => {}
    const t = setup(() => new Promise((r) => (finish = r)))
    expect(t.gate.playing()).toBe(false)
    const first = t.gate.request('visitor')
    expect(t.gate.playing()).toBe(true)
    expect(await t.gate.request('offline_x2')).toBe('unavailable')
    finish('earned')
    expect(await first).toBe('earned')
    expect(t.gate.playing()).toBe(false)
    expect(t.shown()).toBe(1)
  })

  it('reports how each ad ended, and nothing for VIP or past the cap', async () => {
    const t = setup(async () => 'earned')
    for (let i = 0; i <= AD_DAILY_CAP; i++) await t.gate.request('visitor')
    expect(t.results).toEqual(Array(AD_DAILY_CAP).fill('visitor:earned'))
    grantPerk(t.s, 'vip')
    await t.gate.request('visitor')
    expect(t.results).toHaveLength(AD_DAILY_CAP)
  })
})
