import { describe, expect, it } from 'vitest'
import { parseSound, SCORE } from '../../src/platform/sound'

describe('SCORE', () => {
  it('gives every cue short, audible, in-range notes', () => {
    for (const [cue, notes] of Object.entries(SCORE)) {
      expect(notes.length, cue).toBeGreaterThan(0)
      for (const n of notes) {
        expect(n.at, cue).toBeGreaterThanOrEqual(0)
        expect(n.dur, cue).toBeGreaterThan(0.03)
        expect(n.gain, cue).toBeGreaterThan(0)
        expect(n.gain, cue).toBeLessThanOrEqual(1)
        if (n.freq !== null) expect(n.freq, cue).toBeGreaterThan(20)
      }
      // Effects stay snappy: nothing rings past 0.7 s.
      expect(Math.max(...notes.map((n) => n.at + n.dur)), cue).toBeLessThanOrEqual(0.7)
    }
  })
})

describe('SCORE for visitors', () => {
  it('has a visitor bell and a boost fanfare unlike the unlock one', () => {
    expect(SCORE.visitor.length).toBeGreaterThan(0)
    expect(SCORE.boost.length).toBeGreaterThan(0)
    expect(SCORE.boost).not.toEqual(SCORE.unlock)
  })
})

describe('parseSound', () => {
  it('is on unless turned off', () => {
    expect(parseSound(null)).toBe(true)
    expect(parseSound('on')).toBe(true)
    expect(parseSound('off')).toBe(false)
  })
})
