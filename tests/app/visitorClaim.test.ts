import { describe, expect, it } from 'vitest'
import type { AdOutcome } from '../../src/app/rewardGate'
import { createVisitorClaim } from '../../src/app/visitorClaim'
import { spawnVisitor } from '../../src/core/boosts'
import { createInitialState } from '../../src/core/state'
import type { GameState } from '../../src/core/types'

function setup(reward: () => Promise<AdOutcome>) {
  const s: GameState = createInitialState(0)
  s.stations['som-tam'].level = 1
  spawnVisitor(s, 'income')
  s.visitor!.engaged = true
  let closed = 0
  let calls = 0
  const flow = createVisitorClaim({
    state: () => s,
    requestReward: () => {
      calls++
      return reward()
    },
    onClaimed: () => {},
    close: () => closed++,
  })
  return { s, flow, closed: () => closed, calls: () => calls }
}

describe('visitor claim flow', () => {
  it('claims the boost when the reward is granted', async () => {
    const t = setup(async () => 'earned')
    await t.flow.claim()
    expect(t.s.boosts.income).toBeGreaterThan(0)
    expect(t.s.visitor).toBeNull()
    expect(t.closed()).toBe(1)
  })

  it('releases the visitor when the ad is skipped, so they can walk off', async () => {
    const t = setup(async () => 'skipped')
    await t.flow.claim()
    expect(t.s.visitor).not.toBeNull()
    expect(t.s.visitor!.engaged).toBe(false)
    expect(t.closed()).toBe(1)
  })

  it('releases the visitor when the reward throws', async () => {
    const t = setup(async () => {
      throw new Error('ad failed')
    })
    await t.flow.claim()
    expect(t.s.visitor!.engaged).toBe(false)
    expect(t.closed()).toBe(1)
  })

  it('keeps the offer open when no ad is available, so the player can try again', async () => {
    let next: AdOutcome = 'unavailable'
    const t = setup(async () => next)
    await t.flow.claim()
    expect(t.flow.unavailable()).toBe(true)
    expect(t.closed()).toBe(0)
    expect(t.s.visitor!.engaged).toBe(true)
    next = 'earned'
    await t.flow.claim()
    expect(t.flow.unavailable()).toBe(false)
    expect(t.s.boosts.income).toBeGreaterThan(0)
    expect(t.closed()).toBe(1)
  })

  it('forgets the failed ad once the visitor is dismissed', async () => {
    const t = setup(async () => 'unavailable')
    await t.flow.claim()
    t.flow.dismiss()
    expect(t.flow.unavailable()).toBe(false)
    expect(t.closed()).toBe(1)
  })

  it('ignores a second claim and any dismiss while the reward is pending', async () => {
    let grant!: (o: AdOutcome) => void
    const t = setup(() => new Promise((r) => (grant = r)))
    const first = t.flow.claim()
    expect(t.flow.pending()).toBe(true)
    void t.flow.claim()
    t.flow.dismiss()
    expect(t.calls()).toBe(1)
    expect(t.s.visitor).not.toBeNull()
    grant('earned')
    await first
    expect(t.s.boosts.income).toBeGreaterThan(0)
    expect(t.flow.pending()).toBe(false)
  })

  it('dismiss sends the visitor away and closes', () => {
    const t = setup(async () => 'earned')
    t.flow.dismiss()
    expect(t.s.visitor).toBeNull()
    expect(t.closed()).toBe(1)
  })
})
