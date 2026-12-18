import { BASE_PATIENCE_SEC as PATIENCE_SEC } from '../../src/core/data'
import { describe, expect, it } from 'vitest'
import { CHILD_OUTFITS, CUSTOMER_OUTFITS, FIDGETS, HAIRS } from '../../src/art/characters'
import { ARCHETYPE_IDS, CHARACTER_IDS, CHARACTERS } from '../../src/core/customers'
import {
  ANGRY_SEC,
  ARCHETYPE_LOOKS,
  ARCHETYPE_SHEETS,
  archetypeLook,
  BORED_SEC,
  facingFor,
  fidgetGap,
  IDLE_STYLES,
  pickFidget,
  queueFeeling,
  queueView,
  patienceLeft,
  patienceTone,
} from '../../src/render/customerLook'

describe('queueFeeling', () => {
  it('goes neutral → bored → angry as the wait grows', () => {
    expect(queueFeeling(0, false)).toEqual({ mood: 'neutral', emote: null })
    expect(queueFeeling(BORED_SEC, false)).toEqual({ mood: 'bored', emote: null })
    expect(queueFeeling(ANGRY_SEC, false)).toEqual({ mood: 'angry', emote: 'anger' })
  })

  it('a ready dish beats impatience', () => {
    expect(queueFeeling(ANGRY_SEC + 10, true)).toEqual({ mood: 'excited', emote: 'excl' })
  })
})

describe('facingFor', () => {
  it('uses side views for sideways moves', () => {
    expect(facingFor(-10, 3)).toBe('left')
    expect(facingFor(10, -3)).toBe('right')
  })

  it('uses back/front for mostly vertical moves', () => {
    expect(facingFor(1, -10)).toBe('back')
    expect(facingFor(1, 10)).toBe('front')
  })
})

describe('queueView', () => {
  it('mostly faces the cart and sometimes glances sideways', () => {
    const views = Array.from({ length: 200 }, (_, i) => queueView(i * 0.1, 7))
    const back = views.filter((v) => v === 'back').length
    expect(back).toBeGreaterThan(140)
    expect(back).toBeLessThan(200)
    expect(views.some((v) => v === 'left' || v === 'right')).toBe(true)
  })
})

describe('patience bar', () => {
  it('runs from full on arrival to empty at the walk-out time, clamped', () => {
    expect(patienceLeft(0)).toBe(1)
    expect(patienceLeft(PATIENCE_SEC / 2)).toBeCloseTo(0.5)
    expect(patienceLeft(PATIENCE_SEC)).toBe(0)
    expect(patienceLeft(PATIENCE_SEC * 2)).toBe(0)
    expect(patienceLeft(30, 60)).toBeCloseTo(0.5)
  })

  it('turns from ok to low to critical as it drains', () => {
    expect(patienceTone(1)).toBe('ok')
    expect(patienceTone(0.4)).toBe('low')
    expect(patienceTone(0.1)).toBe('critical')
  })
})

describe('fidgets in the queue', () => {
  it('waits 4–10 s between fidgets, the same for the same customer', () => {
    for (let n = 0; n < 50; n++) {
      const gap = fidgetGap(42, n)
      expect(gap).toBeGreaterThanOrEqual(4)
      expect(gap).toBeLessThan(10)
      expect(fidgetGap(42, n)).toBe(gap)
    }
  })

  it('mixes all fidgets when calm and mostly taps when bored', () => {
    const calm = new Set(Array.from({ length: 60 }, (_, n) => pickFidget(7, n, 'neutral')))
    // Without an archetype (previews) customers keep the original four.
    expect([...calm].sort()).toEqual(['peek', 'scratch', 'stretch', 'tap'])
    const taps = Array.from({ length: 60 }, (_, n) => pickFidget(7, n, 'bored')).filter((f) => f === 'tap').length
    expect(taps).toBeGreaterThan(36)
  })
})

describe('archetype looks', () => {
  it('only uses outfits and hairstyles that exist', () => {
    for (const id of ARCHETYPE_IDS) {
      for (const o of ARCHETYPE_LOOKS[id].outfits) expect(CUSTOMER_OUTFITS[o]).toBeDefined()
      for (const h of ARCHETYPE_LOOKS[id].hairs) expect(HAIRS).toContain(h)
    }
  })

  it('gives every archetype at least three distinct looks', () => {
    for (const id of ARCHETYPE_IDS) {
      const looks = new Set(Array.from({ length: 200 }, (_, i) => JSON.stringify(archetypeLook(id, i * 2654435761 >>> 0))))
      expect(looks.size, id).toBeGreaterThanOrEqual(3)
    }
  })

  it('is stable for the same appearance seed', () => {
    expect(archetypeLook('office', 12345)).toEqual(archetypeLook('office', 12345))
  })

  it('dresses office workers in a tie and students with a backpack', () => {
    for (let i = 0; i < 20; i++) {
      expect(archetypeLook('office', i).gear).toBe('tie')
      expect(archetypeLook('student', i).gear).toBe('backpack')
    }
  })

  it('brings a child only with families', () => {
    for (const id of ARCHETYPE_IDS) {
      for (let i = 0; i < 20; i++) {
        const { child, sheet } = archetypeLook(id, i * 7919)
        if (id === 'family' && sheet === 'momKid') expect(child).toBeNull() // the sheet already carries the kid
        else if (id === 'family') expect(CHILD_OUTFITS[child!.outfit]).toBeDefined()
        else expect(child).toBeNull()
      }
    }
  })
})

describe('archetype idling', () => {
  it('gives every archetype at least two fidgets that exist', () => {
    for (const id of ARCHETYPE_IDS) {
      const pool = new Set(IDLE_STYLES[id].fidgets)
      expect(pool.size, id).toBeGreaterThanOrEqual(2)
      for (const f of pool) expect(FIDGETS).toContain(f)
    }
  })

  it('has office workers check their watch and food lovers hop', () => {
    const picks = (id: 'office' | 'foodie') => new Set(Array.from({ length: 60 }, (_, n) => pickFidget(3, n, 'neutral', id)))
    expect(picks('office').has('watch')).toBe(true)
    expect(picks('foodie').has('hop')).toBe(true)
    expect(picks('office').has('hop')).toBe(false)
  })

  it('still mostly taps when bored, whatever the archetype', () => {
    for (const id of ARCHETYPE_IDS) {
      const taps = Array.from({ length: 60 }, (_, n) => pickFidget(7, n, 'bored', id)).filter((f) => f === 'tap').length
      expect(taps, id).toBeGreaterThan(36)
    }
  })

  it('keeps office workers restless and locals unhurried', () => {
    const mean = (id: 'office' | 'local') => Array.from({ length: 100 }, (_, n) => fidgetGap(9, n, id)).reduce((a, b) => a + b) / 100
    expect(mean('office')).toBeLessThan(mean('local'))
    for (let n = 0; n < 50; n++) {
      const [lo, hi] = IDLE_STYLES.local.gap
      const g = fidgetGap(9, n, 'local')
      expect(g >= lo && g < hi).toBe(true)
    }
  })

  it('shows a heart when a food lover\'s dish is ready', () => {
    expect(queueFeeling(0, true, 'foodie')).toEqual({ mood: 'excited', emote: 'heart' })
    expect(queueFeeling(0, true, 'office')).toEqual({ mood: 'excited', emote: 'excl' })
  })
})

describe('customer characters', () => {
  it('draws a customer as their own character', () => {
    expect(archetypeLook('local', 1, 'grandma').sheet).toBe('grandma')
    expect(archetypeLook('foodie', 99, 'capGuy').sheet).toBe('capGuy')
  })

  it('lists every character under the same archetypes in core and render', () => {
    for (const id of CHARACTER_IDS) {
      const inRender = ARCHETYPE_IDS.filter((a) => ARCHETYPE_SHEETS[a]?.ids.includes(id))
      expect(inRender).toEqual([...CHARACTERS[id].archetypes])
    }
  })
})
