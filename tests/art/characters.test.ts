import { describe, expect, it } from 'vitest'
import {
  ANIMS,
  CHAR_H,
  CHAR_W,
  CUSTOMER_OUTFITS,
  customerFrame,
  EMOTE_BUBBLE,
  EMOTES,
  frameCount,
  MOODS,
  VENDOR_ANIMS,
  VENDOR_COUNTER_ROW,
  VENDOR_FRAMES,
  VENDOR_H,
  VENDOR_W,
  vendorFrame,
  WOK_X,
  wokFrame,
  VIEWS,
} from '../../src/art/characters'
import { PAL, type Sprite } from '../../src/art/pixels'

function valid(s: Sprite): void {
  expect(s.rows.length).toBe(s.h)
  for (const row of s.rows) {
    expect(row.length).toBe(s.w)
    for (const ch of row) expect(ch === '.' || ch in PAL, `char ${ch}`).toBe(true)
  }
}

describe('customer frames', () => {
  it('every view, animation, frame and mood is a valid 24×32 sprite', () => {
    for (const view of VIEWS)
      for (const anim of ANIMS)
        for (const mood of MOODS)
          for (let frame = 0; frame < frameCount(view, anim); frame++) {
            const s = customerFrame({ view, anim, frame, mood })
            expect([s.w, s.h]).toEqual([CHAR_W, CHAR_H])
            valid(s)
          }
  })

  it('side walk has 8 frames, the rest 4', () => {
    expect(frameCount('left', 'walk')).toBe(8)
    expect(frameCount('right', 'walk')).toBe(8)
    expect(frameCount('front', 'walk')).toBe(4)
    expect(frameCount('back', 'idle')).toBe(4)
  })

  it('right view mirrors left view', () => {
    const l = customerFrame({ view: 'left', anim: 'walk', frame: 3, mood: 'happy' })
    const r = customerFrame({ view: 'right', anim: 'walk', frame: 3, mood: 'happy' })
    expect(r.rows).toEqual(l.rows.map((row) => [...row].reverse().join('')))
  })

  it('walk frames differ from each other', () => {
    const frames = Array.from({ length: 8 }, (_, f) => customerFrame({ view: 'left', anim: 'walk', frame: f, mood: 'neutral' }).rows.join())
    expect(new Set(frames).size).toBe(8)
  })

  it('moods change the front face but not the back of the head', () => {
    const face = (mood: (typeof MOODS)[number], view: 'front' | 'back') =>
      customerFrame({ view, anim: 'idle', frame: 0, mood }).rows.join()
    expect(new Set(MOODS.map((m) => face(m, 'front'))).size).toBe(MOODS.length)
    expect(new Set(MOODS.map((m) => face(m, 'back'))).size).toBe(1)
  })

  it('feet touch the bottom row when standing', () => {
    const s = customerFrame({ view: 'front', anim: 'idle', frame: 0, mood: 'neutral' })
    expect(s.rows[CHAR_H - 1]).toMatch(/k/)
  })

  it('outfits only swap palette keys', () => {
    for (const o of CUSTOMER_OUTFITS) for (const k of Object.keys(o)) expect(k in PAL).toBe(true)
  })

  it('emotes are valid sprites', () => {
    valid(EMOTE_BUBBLE)
    for (const e of Object.values(EMOTES)) valid(e.icon)
  })
})

describe('vendor frames', () => {
  it('every animation frame and mood is a valid sprite of the same size', () => {
    for (const anim of VENDOR_ANIMS)
      for (let frame = 0; frame < VENDOR_FRAMES; frame++)
        for (const mood of [undefined, ...MOODS]) {
          const s = vendorFrame({ anim, frame, mood })
          expect([s.w, s.h]).toEqual([VENDOR_W, VENDOR_H])
          valid(s)
        }
  })

  it('each animation actually moves', () => {
    for (const anim of VENDOR_ANIMS) {
      const frames = Array.from({ length: VENDOR_FRAMES }, (_, frame) => vendorFrame({ anim, frame }).rows.join())
      expect(new Set(frames).size, anim).toBeGreaterThan(1)
    }
  })

  it('holds the wok above the counter and tosses it', () => {
    const woks = Array.from({ length: VENDOR_FRAMES }, (_, f) => wokFrame(f))
    for (const w of woks) {
      valid(w.sprite)
      expect(w.y + w.sprite.h).toBeLessThanOrEqual(VENDOR_COUNTER_ROW)
    }
    expect(new Set(woks.map((w) => w.y)).size).toBeGreaterThan(1)
  })

  it('puts the right hand on the wok handle in every cook frame', () => {
    for (let f = 0; f < VENDOR_FRAMES; f++) {
      const body = vendorFrame({ anim: 'cook', frame: f })
      const w = wokFrame(f)
      const handleRow = w.y + w.sprite.rows.findIndex((r) => r.includes('T'))
      const near = [handleRow - 1, handleRow, handleRow + 1].some((y) => 'sS'.includes(body.rows[y]?.[WOK_X + 1] ?? '.'))
      expect(near, `frame ${f}`).toBe(true)
    }
  })

  it('draws the auntie: same size, green apron, flower in her bun, not the vendor', () => {
    for (const anim of VENDOR_ANIMS)
      for (let frame = 0; frame < VENDOR_FRAMES; frame++) {
        const a = vendorFrame({ anim, frame, who: 'auntie' })
        expect([a.w, a.h]).toEqual([VENDOR_W, VENDOR_H])
        valid(a)
        expect(a.rows.join()).not.toBe(vendorFrame({ anim, frame }).rows.join())
      }
    const above = vendorFrame({ anim: 'idle', frame: 0, who: 'auntie' }).rows.slice(0, VENDOR_COUNTER_ROW).join('')
    expect(above).toMatch(/g/)
    expect(above.slice(0, VENDOR_W * 5)).toMatch(/r/)
  })

  it('shows the head above the counter row', () => {
    const s = vendorFrame({ anim: 'idle', frame: 0 })
    expect(s.rows.slice(0, VENDOR_COUNTER_ROW).join('')).toMatch(/s/)
  })
})
