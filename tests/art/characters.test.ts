import { describe, expect, it } from 'vitest'
import {
  ANIMS,
  CHAR_H,
  CHAR_W,
  CHILD_H,
  CHILD_HAIRS,
  CHILD_OUTFITS,
  CHILD_W,
  childFrame,
  childFrameCount,
  CUSTOMER_OUTFITS,
  customerFrame,
  EMOTE_BUBBLE,
  EMOTES,
  FIDGETS,
  fidgetSec,
  frameCount,
  GEARS,
  HAIRS,
  jumpRows,
  MOODS,
  VENDOR_ANIMS,
  VENDOR_COUNTER_ROW,
  VENDOR_FRAMES,
  VENDOR_H,
  VENDOR_SHEET,
  AUNTIE_SHEET,
  VENDOR_W,
  vendorFrame,
  WOK_X,
  wokFrame,
  VIEWS,
} from '../../src/art/characters'
import { PAL, type Sprite } from '../../src/art/pixels'

/** Right size, and every pixel a known palette key. One `expect` per sprite: one per pixel took most of a minute. */
function valid(s: Sprite): void {
  const pal = s.pal ?? PAL
  const wrong: string[] = []
  if (s.rows.length !== s.h) wrong.push(`${s.rows.length} rows, not ${s.h}`)
  s.rows.forEach((row, y) => {
    if (row.length !== s.w) wrong.push(`row ${y} is ${row.length} wide, not ${s.w}`)
    for (const ch of row) if (ch !== '.' && !(ch in pal)) wrong.push(`row ${y}: char ${ch}`)
  })
  expect(wrong).toEqual([])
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

  it('walks and idle breathing have 8 frames in every view, wait has 4', () => {
    expect(frameCount('left', 'walk')).toBe(8)
    expect(frameCount('right', 'walk')).toBe(8)
    expect(frameCount('front', 'walk')).toBe(8)
    expect(frameCount('back', 'walk')).toBe(8)
    expect(frameCount('back', 'idle')).toBe(8)
    expect(frameCount('front', 'wait')).toBe(4)
  })

  it('idle breathes: the head drops a frame after the shoulders', () => {
    const top = (frame: number, row: number) => customerFrame({ view: 'front', anim: 'idle', frame, mood: 'neutral' }).rows[row]
    const firstInk = (frame: number) => customerFrame({ view: 'front', anim: 'idle', frame, mood: 'neutral' }).rows.findIndex((r) => r.includes('k'))
    // Frame 2: shoulders down, head still up. Frame 4: both down, hair settled.
    expect(firstInk(2)).toBe(firstInk(0))
    expect(firstInk(4)).toBe(firstInk(0) + 1)
    expect(top(4, 17)).not.toBe(top(0, 17))
  })

  it('hair trails the head: the crown lags a row the frame the head drops', () => {
    const crown = (hair: (typeof HAIRS)[number], frame: number) =>
      customerFrame({ view: 'front', anim: 'idle', frame, mood: 'neutral', hair }).rows.findIndex((r) => r.includes('k'))
    // Frame 3 the head has just dropped; the hair is still where it was.
    expect(crown('bowl', 3)).toBe(crown('bowl', 2))
    expect(crown('bowl', 4)).toBe(crown('bowl', 2) + 1)
    // A cap is rigid and drops with the head.
    expect(crown('cap', 3)).toBe(crown('cap', 4))
  })

  it('a scene blink shuts the eyes without changing the pose', () => {
    const spec = { view: 'front', anim: 'idle', frame: 0, mood: 'neutral' } as const
    const open = customerFrame(spec).rows
    const shut = customerFrame({ ...spec, blink: true }).rows
    expect(shut).not.toEqual(open)
    expect(shut.slice(18)).toEqual(open.slice(18))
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

  it('every hairstyle draws valid frames in every view', () => {
    for (const hair of HAIRS)
      for (const view of VIEWS)
        for (const anim of ANIMS)
          for (let frame = 0; frame < frameCount(view, anim); frame++) valid(customerFrame({ view, anim, frame, mood: 'neutral', hair }))
  })

  it('hairstyles look different from the front, side and back', () => {
    for (const view of ['front', 'left', 'back'] as const) {
      const heads = HAIRS.map((hair) => customerFrame({ view, anim: 'idle', frame: 0, mood: 'neutral', hair }).rows.slice(0, 18).join())
      expect(new Set(heads).size).toBe(HAIRS.length)
    }
  })

  it('leaving out the hairstyle draws the base bowl cut', () => {
    const spec = { view: 'front', anim: 'idle', frame: 0, mood: 'happy' } as const
    expect(customerFrame(spec).rows).toEqual(customerFrame({ ...spec, hair: 'bowl' }).rows)
  })

  it('front walk lifts each foot in turn, highest on the pass', () => {
    const feet = (frame: number) => customerFrame({ view: 'front', anim: 'walk', frame, mood: 'neutral' }).rows[31]
    // Planted feet reach the bottom row on both sides; a lifted foot leaves its side empty.
    expect(feet(0)).toMatch(/k{4}\.+k{4}/)
    expect(feet(2).slice(0, 12)).not.toMatch(/k/)
    expect(feet(6).slice(12)).not.toMatch(/k/)
  })

  it('fidgets are short one-shots that start and end on the standing pose', () => {
    // Every fidget's first frame is the same plain stand, so they cut in and out cleanly.
    const stand = customerFrame({ view: 'back', anim: FIDGETS[0], frame: 0, mood: 'neutral' }).rows.join()
    for (const f of FIDGETS) {
      expect(fidgetSec(f)).toBeGreaterThan(0.8)
      expect(fidgetSec(f)).toBeLessThan(2.5)
      const n = frameCount('back', f)
      const at = (frame: number) => customerFrame({ view: 'back', anim: f, frame, mood: 'neutral' }).rows.join()
      expect(at(0)).toBe(stand)
      expect(at(n - 1)).toBe(stand)
      expect(new Set(Array.from({ length: n }, (_, i) => at(i))).size).toBeGreaterThanOrEqual(2)
    }
  })

  it('outfits only swap palette keys', () => {
    for (const o of CUSTOMER_OUTFITS) for (const k of Object.keys(o)) expect(k in PAL).toBe(true)
  })

  it('emotes are valid sprites', () => {
    valid(EMOTE_BUBBLE)
    for (const e of Object.values(EMOTES)) valid(e.icon)
  })
})

describe('gear', () => {
  const at = (view: 'front' | 'back' | 'left', gear?: 'backpack' | 'tie' | 'plain') =>
    customerFrame({ view, anim: 'idle', frame: 0, mood: 'neutral', gear }).rows

  it('keeps the base look when no gear is given', () => {
    for (const view of ['front', 'back', 'left'] as const) expect(at(view)).toEqual(at(view, 'backpack'))
  })

  it('looks different with each gear from every view', () => {
    for (const view of ['front', 'back', 'left'] as const) {
      const looks = new Set(GEARS.map((g) => at(view, g).join()))
      // From behind a tie and nothing look alike; the backpack still stands out.
      expect(looks.size, view).toBeGreaterThanOrEqual(view === 'back' ? 2 : 3)
    }
  })

  it('puts trousers on with a tie: no bare skin on the legs', () => {
    const legs = at('front', 'tie').slice(26, 29).join('')
    expect(legs).not.toMatch(/[sS]/)
    expect(at('front', 'plain').slice(26, 29).join('')).toMatch(/s/)
  })

  it('stays inside the frame for every gear, view and fidget', () => {
    for (const gear of GEARS)
      for (const view of ['front', 'back', 'left', 'right'] as const)
        for (const anim of FIDGETS)
          for (let f = 0; f < frameCount(view, anim); f++) {
            const s = customerFrame({ view, anim, frame: f, mood: 'neutral', gear })
            expect(s.rows).toHaveLength(CHAR_H)
            for (const r of s.rows) expect(r).toHaveLength(CHAR_W)
          }
  })
})

describe('hop', () => {
  it('leaves the ground mid-hop and lands back on it', () => {
    const n = frameCount('back', 'hop')
    const lifts = Array.from({ length: n }, (_, i) => jumpRows('hop', i))
    expect(lifts[0]).toBe(0)
    expect(lifts[n - 1]).toBe(0)
    expect(Math.max(...lifts)).toBeGreaterThan(0)
  })

  it('never lifts anything but the hop', () => {
    for (const anim of ANIMS) if (anim !== 'hop') for (let i = 0; i < 10; i++) expect(jumpRows(anim, i)).toBe(0)
  })
})

describe('child frames', () => {
  it('draws every view, anim, hairstyle and mood at the child size', () => {
    for (const view of ['front', 'back', 'left', 'right'] as const)
      for (const anim of ['idle', 'walk', 'peek'] as const)
        for (const hair of CHILD_HAIRS)
          for (const mood of MOODS)
            for (let f = 0; f < childFrameCount(anim); f++) {
              const s = childFrame({ view, anim, frame: f, mood, hair })
              expect(s.w).toBe(CHILD_W)
              expect(s.h).toBe(CHILD_H)
              expect(s.rows).toHaveLength(CHILD_H)
              for (const r of s.rows) expect(r).toHaveLength(CHILD_W)
            }
  })

  it('stands on the bottom of its frame and is shorter than an adult', () => {
    const s = childFrame({ view: 'front', anim: 'idle', frame: 0, mood: 'neutral', hair: 'tuft' })
    expect(s.rows[CHILD_H - 1]).toMatch(/k/)
    expect(CHILD_H).toBeLessThan(CHAR_H)
  })

  it('mirrors the right view from the left', () => {
    const l = childFrame({ view: 'left', anim: 'walk', frame: 1, mood: 'happy', hair: 'pigtails' }).rows
    const r = childFrame({ view: 'right', anim: 'walk', frame: 1, mood: 'happy', hair: 'pigtails' }).rows
    expect(r).toEqual(l.map((row) => [...row].reverse().join('')))
  })

  it('walks: frames differ', () => {
    const frames = new Set(Array.from({ length: childFrameCount('walk') }, (_, f) => childFrame({ view: 'front', anim: 'walk', frame: f, mood: 'neutral', hair: 'tuft' }).rows.join()))
    expect(frames.size).toBeGreaterThan(1)
  })

  it('child outfits only swap palette keys', () => {
    for (const o of CHILD_OUTFITS) for (const k of Object.keys(o)) expect(k in PAL).toBe(true)
  })
})

describe('vendor frames', () => {
  it('every animation frame and mood is a valid sprite of the same size', () => {
    for (const anim of VENDOR_ANIMS)
      for (let frame = 0; frame < VENDOR_FRAMES; frame++)
        for (const mood of [undefined, ...MOODS]) {
          const s = vendorFrame({ anim, frame, mood })
          expect([s.w, s.h]).toEqual([VENDOR_SHEET.w, VENDOR_SHEET.h])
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
      // The drawn sheet sits VENDOR_SHEET.dx/dy off the code-drawn frame the wok was laid out for.
      const x = WOK_X + 1 + VENDOR_SHEET.dx
      const near = [-1, 0, 1, 2].some((d) => [x - 1, x, x + 1].some((cx) => (body.rows[handleRow + VENDOR_SHEET.dy + d]?.[cx] ?? '.') !== '.'))
      expect(near, `frame ${f}`).toBe(true)
    }
  })

  it('draws the auntie from her own sheet, the same size as the vendor, not the vendor', () => {
    for (const anim of VENDOR_ANIMS)
      for (let frame = 0; frame < VENDOR_FRAMES; frame++) {
        const a = vendorFrame({ anim, frame, who: 'auntie' })
        expect([a.w, a.h]).toEqual([VENDOR_SHEET.w, VENDOR_SHEET.h])
        expect(a.pal).toBe(AUNTIE_SHEET.palette)
        valid(a)
        expect(a.rows.join()).not.toBe(vendorFrame({ anim, frame }).rows.join())
      }
  })

  it('shows the head above the counter row', () => {
    const s = vendorFrame({ anim: 'idle', frame: 0 })
    // Most of the drawing, the whole head included, is above the counter.
    const above = s.rows.slice(0, VENDOR_SHEET.counterRow).join('').replace(/\./g, '').length
    const all = s.rows.join('').replace(/\./g, '').length
    expect(above / all).toBeGreaterThan(0.85)
  })
})
