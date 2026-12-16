import { describe, expect, it } from 'vitest'
import { createTracker } from '../../src/platform/analytics'

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('analytics', () => {
  it('logs the event with its params', async () => {
    const sent: unknown[] = []
    const track = createTracker(async () => ({ FirebaseAnalytics: { logEvent: async (e: unknown) => void sent.push(e) } }) as never)
    track('ad_result', { placement: 'visitor', outcome: 'earned' })
    await flush()
    expect(sent).toEqual([{ name: 'ad_result', params: { placement: 'visitor', outcome: 'earned' } }])
  })

  it('never lets a failure reach the game', async () => {
    const broken = createTracker(async () => Promise.reject(new Error('no plugin')))
    expect(() => broken('tutorial_skip', { step: 'cook' })).not.toThrow()
    await flush()
  })
})
