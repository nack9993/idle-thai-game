import { describe, expect, it } from 'vitest'
import { runBot } from '../../src/core/bot'
import { LOCATIONS, STATIONS } from '../../src/core/data'

/** The reference player farms by hand every ~150 s (spec: Balance). */
const FARM_EVERY_SEC = 150
const firstSession = runBot({ seconds: 2 * 3600, tapsPerSec: 2, farmEverySec: FARM_EVERY_SEC })

describe('first-session balance (spec: new dish every 2–5 min, first prestige at 1–2 h)', () => {
  const report = firstSession

  it('unlocks every dish within the first hour', () => {
    for (const { id } of STATIONS) {
      expect(report.unlockTimesSec[id], id).toBeDefined()
      expect(report.unlockTimesSec[id]!, id).toBeLessThanOrEqual(3600)
    }
  })

  it('spaces dish unlocks 2–5 minutes apart', () => {
    const times = STATIONS.map(({ id }) => report.unlockTimesSec[id] ?? Infinity)
    for (let i = 1; i < times.length; i++) {
      const gap = times[i] - times[i - 1]
      expect(gap, STATIONS[i].id).toBeGreaterThanOrEqual(120)
      expect(gap, STATIONS[i].id).toBeLessThanOrEqual(300)
    }
  })

  it('makes the first prestige available between 1 and 2 hours', () => {
    expect(report.firstPrestigeReadySec).not.toBeNull()
    expect(report.firstPrestigeReadySec!).toBeGreaterThanOrEqual(3600)
    expect(report.firstPrestigeReadySec!).toBeLessThanOrEqual(7200)
  })

  it('a farming player covers 60–100% of ingredients', () => {
    expect(report.farmCoverage).toBeGreaterThanOrEqual(0.6)
    expect(report.farmCoverage).toBeLessThanOrEqual(1)
  })
}, 60_000)

describe('no-farm player (spec: ~70% income, slower but finishes)', () => {
  const report = runBot({ seconds: 4 * 3600, tapsPerSec: 2, farmEverySec: 0 })

  it('still reaches the first prestige within 3.5 h', () => {
    expect(report.firstPrestigeReadySec).not.toBeNull()
    expect(report.firstPrestigeReadySec!).toBeLessThanOrEqual(3.5 * 3600)
  })

  it('is slower than the farming player', () => {
    expect(firstSession.firstPrestigeReadySec!).toBeLessThan(report.firstPrestigeReadySec!)
  })
}, 60_000)

describe('lease pacing across all locations', () => {
  const report = runBot({ seconds: 12 * 3600, tapsPerSec: 2, autoMove: true, farmEverySec: FARM_EVERY_SEC })
  const mins = report.runSecByLocation.map((s) => s / 60)

  it('reaches the last location within 12 hours of active play', () => {
    expect(mins).toHaveLength(LOCATIONS.length - 1)
  })

  it('spends 1–4 hours at each location', () => {
    for (const m of mins) {
      expect(m).toBeGreaterThanOrEqual(60)
      expect(m).toBeLessThanOrEqual(240)
    }
  })

  it('never makes a later location much quicker than the one before', () => {
    for (let i = 1; i < mins.length; i++) expect(mins[i]).toBeGreaterThanOrEqual(mins[i - 1] * 0.9)
  })
}, 60_000)
