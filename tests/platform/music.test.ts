import { describe, expect, it } from 'vitest'
import { BAR_EIGHTHS, barDrums, barSec, barTones, midiHz, type MusicMood, PHRASES } from '../../src/platform/music'

const MOODS = Object.keys(PHRASES) as MusicMood[]

describe('music', () => {
  it('gives every track the same 8-bar form, each bar exactly 8 eighths', () => {
    for (const [mood, p] of Object.entries(PHRASES)) {
      expect(p.melody.length, mood).toBe(8)
      expect(p.bass.length, mood).toBe(8)
      p.melody.forEach((bar, i) => expect(bar.reduce((n, [, len]) => n + len, 0), `${mood} bar ${i}`).toBe(BAR_EIGHTHS))
      if (p.drums) expect(p.drums, mood).toMatch(/^[ksh.]{8}$/)
    }
  })

  it('keeps every tone audible, gentle and inside its bar, day and night', () => {
    for (const mood of MOODS) {
      for (const quiet of [false, true]) {
        for (let bar = 0; bar < 8; bar++) {
          for (const tone of barTones(mood, bar, quiet)) {
            expect(tone.freq, mood).toBeGreaterThan(40)
            expect(tone.freq, mood).toBeLessThan(2000)
            expect(tone.gain, mood).toBeGreaterThan(0)
            expect(tone.gain, mood).toBeLessThanOrEqual(0.3)
            expect(tone.at + tone.dur, mood).toBeLessThanOrEqual(barSec(mood) + 1e-9)
          }
        }
      }
    }
  })

  it('gives each location and the farm its own tune', () => {
    const tunes = (['soi', 'talad-nat', 'tuek-thaew', 'yaowarat', 'hang', 'farm'] as const).map((m) => PHRASES[m])
    expect(new Set(tunes).size).toBe(tunes.length)
  })

  it('drops the drums at night', () => {
    expect(barDrums('talad-nat').length).toBeGreaterThan(0)
    expect(barDrums('talad-nat', true)).toEqual([])
    for (const h of barDrums('talad-nat')) expect(h.at).toBeLessThan(barSec('talad-nat'))
  })

  it('loops the bar index', () => {
    expect(barTones('warm', 8)).toEqual(barTones('warm', 0))
  })

  it('maps MIDI 69 to A440', () => {
    expect(midiHz(69)).toBe(440)
  })
})
