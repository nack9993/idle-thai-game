import { describe, expect, it } from 'vitest'
import { BAR_EIGHTHS, barTones, EIGHTH_SEC, midiHz, PHRASES } from '../../src/platform/music'

describe('music', () => {
  it('gives both moods the same 8-bar form, each bar exactly 8 eighths', () => {
    for (const [mood, p] of Object.entries(PHRASES)) {
      expect(p.melody.length, mood).toBe(8)
      expect(p.bass.length, mood).toBe(8)
      p.melody.forEach((bar, i) => expect(bar.reduce((n, [, len]) => n + len, 0), `${mood} bar ${i}`).toBe(BAR_EIGHTHS))
    }
  })

  it('keeps every tone audible, gentle and inside its bar', () => {
    for (const mood of ['warm', 'soft'] as const) {
      for (let bar = 0; bar < 8; bar++) {
        for (const tone of barTones(mood, bar)) {
          expect(tone.freq).toBeGreaterThan(40)
          expect(tone.freq).toBeLessThan(2000)
          expect(tone.gain).toBeGreaterThan(0)
          expect(tone.gain).toBeLessThanOrEqual(0.3)
          expect(tone.at + tone.dur).toBeLessThanOrEqual(BAR_EIGHTHS * EIGHTH_SEC + 1e-9)
        }
      }
    }
  })

  it('loops the bar index', () => {
    expect(barTones('warm', 8)).toEqual(barTones('warm', 0))
  })

  it('maps MIDI 69 to A440', () => {
    expect(midiHz(69)).toBe(440)
  })
})
