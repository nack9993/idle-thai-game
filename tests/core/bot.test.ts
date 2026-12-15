import { describe, expect, it } from 'vitest'
import { runBot } from '../../src/core/bot'

describe('balance bot', () => {
  // re-enabled in Task 6
  it.skip('claiming boosts reaches the first move sooner', () => {
    const plain = runBot({ seconds: 2 * 3600, tapsPerSec: 2 })
    const boosted = runBot({ seconds: 2 * 3600, tapsPerSec: 2, claimBoosts: true })
    expect(plain.firstPrestigeReadySec).not.toBeNull()
    expect(boosted.firstPrestigeReadySec).not.toBeNull()
    expect(boosted.firstPrestigeReadySec!).toBeLessThan(plain.firstPrestigeReadySec!)
  })
})
