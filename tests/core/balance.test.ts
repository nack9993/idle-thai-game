import { describe, expect, it } from 'vitest'
import { runBot } from '../../src/core/bot'
import { LOCATIONS, STATIONS } from '../../src/core/data'

describe('first-session balance (spec: new dish every 2–5 min, first prestige at 1–2 h)', () => {
  const report = runBot({ seconds: 2 * 3600, tapsPerSec: 2 })

  it('unlocks every dish within the first hour', () => {
    for (const { id } of STATIONS) {
      expect(report.unlockTimesSec[id], id).toBeDefined()
      expect(report.unlockTimesSec[id]!, id).toBeLessThanOrEqual(3600)
    }
  })

  // re-enabled in Task 6
  it.skip('spaces dish unlocks 2–5 minutes apart', () => {
    const times = STATIONS.map(({ id }) => report.unlockTimesSec[id] ?? Infinity)
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1]
      expect(gap, STATIONS[i].id).toBeGreaterThanOrEqual(120)
      expect(gap, STATIONS[i].id).toBeLessThanOrEqual(300)
    }
  })

  // re-enabled in Task 6
  it.skip('makes the first prestige available between 1 and 2 hours', () => {
    expect(report.firstPrestigeReadySec).not.toBeNull()
    expect(report.firstPrestigeReadySec!).toBeGreaterThanOrEqual(3600)
    expect(report.firstPrestigeReadySec!).toBeLessThanOrEqual(7200)
  })
}, 60_000)

describe('lease pacing across all locations', () => {
  const report = runBot({ seconds: 12 * 3600, tapsPerSec: 2, autoMove: true })
  const mins = report.runSecByLocation.map((s) => s / 60)

  // re-enabled in Task 6
  it.skip('reaches the last location within 12 hours of active play', () => {
    expect(mins).toHaveLength(LOCATIONS.length - 1)
  })

  // re-enabled in Task 6
  it.skip('spends 1–4 hours at each location', () => {
    for (const m of mins) {
      expect(m).toBeGreaterThanOrEqual(60)
      expect(m).toBeLessThanOrEqual(240)
    }
  })

  it('never makes a later location much quicker than the one before', () => {
    for (let i = 1; i < mins.length; i++) expect(mins[i]).toBeGreaterThanOrEqual(mins[i - 1] * 0.9)
  })
}, 60_000)
