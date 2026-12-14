import { describe, expect, it } from 'vitest'
import { cameraAt, coverRect, isTitle, nextPos, SCENES, STORY_START, type StoryPos, totalSec } from '../../src/app/story'
import { en, th } from '../../src/ui/i18n'

describe('story', () => {
  it('tells the five beats in order and ends on the title card', () => {
    expect(SCENES.map((s) => s.id)).toEqual(['dream', 'setback', 'alone', 'cart', 'journey'])
    expect(SCENES.at(-1)!.image).toBeNull()
    expect(SCENES.slice(0, -1).every((s) => s.image !== null && s.lines.length > 0)).toBe(true)
  })

  it('walks every line, one at a time, then ends', () => {
    const seen: string[] = []
    let p: StoryPos | 'end' = STORY_START
    let steps = 0
    while (p !== 'end' && steps++ < 100) {
      if (p.line >= 0) seen.push(SCENES[p.scene].lines[p.line].key)
      p = nextPos(p)
    }
    expect(p).toBe('end')
    expect(seen).toEqual(SCENES.flatMap((s) => s.lines.map((l) => l.key)))
  })

  it('reaches the title card before ending', () => {
    let p: StoryPos | 'end' = STORY_START
    let last: StoryPos = STORY_START
    while (p !== 'end') {
      last = p
      p = nextPos(p)
    }
    expect(isTitle(last)).toBe(true)
  })

  it('has every line in Thai and English', () => {
    for (const l of SCENES.flatMap((s) => s.lines)) {
      expect(th[l.key].length, l.key).toBeGreaterThan(0)
      expect(en[l.key].length, l.key).toBeGreaterThan(0)
    }
  })

  it('runs 45–60 s when nobody taps', () => {
    expect(totalSec()).toBeGreaterThanOrEqual(45)
    expect(totalSec()).toBeLessThanOrEqual(60)
  })

  it('keeps the image covering the frame wherever the camera looks', () => {
    for (const sc of SCENES) {
      for (const k of [0, 0.3, 0.7, 1]) {
        const cam = cameraAt(sc, k)
        for (const [fw, fh] of [[390, 487], [1200, 600]]) {
          const r = coverRect(fw, fh, cam)
          expect(r.x).toBeLessThanOrEqual(0.001)
          expect(r.y).toBeLessThanOrEqual(0.001)
          expect(r.x + r.w).toBeGreaterThanOrEqual(fw - 0.001)
          expect(r.y + r.h).toBeGreaterThanOrEqual(fh - 0.001)
        }
      }
    }
  })

  it('eases the camera from its start to its end', () => {
    const sc = SCENES[1]
    expect(cameraAt(sc, 0)).toEqual(sc.from)
    const end = cameraAt(sc, 1)
    expect(end.x).toBeCloseTo(sc.to.x)
    expect(end.y).toBeCloseTo(sc.to.y)
    expect(end.zoom).toBeCloseTo(sc.to.zoom)
  })
})
