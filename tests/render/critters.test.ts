import { describe, expect, it } from 'vitest'
import { ANIMAL_IDS } from '../../src/core/data'
import { nextRandom } from '../../src/core/rng'
import { critterPos, critterSpeed, herdSize, spawnHerd, stepCritter } from '../../src/render/critters'
import type { Rect } from '../../src/render/layout'

const BOX: Rect = { x: 20, y: 40, w: 80, h: 50 }

function seeded(seed: number): () => number {
  let s = seed
  return () => {
    const [v, next] = nextRandom(s)
    s = next
    return v
  }
}

const inside = (p: { x: number; y: number }, b: Rect) =>
  p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h

describe('spawnHerd', () => {
  it('spawns the herd size inside the box', () => {
    for (const a of ANIMAL_IDS) {
      const herd = spawnHerd(a, BOX, 7)
      expect(herd).toHaveLength(herdSize[a])
      for (const c of herd) expect(inside(c, BOX)).toBe(true)
    }
  })
})

describe('stepCritter', () => {
  it('stays inside its box over 10 000 steps', () => {
    const rand = seeded(42)
    const c = spawnHerd('pork', BOX, 1)[0]
    for (let i = 0; i < 10_000; i++) {
      const now = i * 0.25
      stepCritter(c, BOX, now, rand, true)
      expect(inside(critterPos(c, now), BOX)).toBe(true)
      expect(inside(c, BOX)).toBe(true)
    }
  })

  it('faces the way it walks', () => {
    const rand = seeded(3)
    const c = spawnHerd('poultry', BOX, 2)[0]
    let walks = 0
    for (let i = 0; i < 2000; i++) {
      const now = i * 0.25
      const fromX = c.x
      const before = c.untilSec
      stepCritter(c, BOX, now, rand, true)
      if (c.untilSec !== before && c.mode === 'walk' && Math.abs(c.x - fromX) > 2) {
        walks++
        expect(c.face).toBe(c.x > fromX ? 1 : -1)
      }
    }
    expect(walks).toBeGreaterThan(10)
  })

  it('shrimp never peck', () => {
    const rand = seeded(9)
    const c = spawnHerd('shrimp', BOX, 3)[0]
    for (let i = 0; i < 5000; i++) {
      stepCritter(c, BOX, i * 0.25, rand, false, critterSpeed('shrimp'))
      expect(c.mode).not.toBe('peck')
    }
  })

  it('does nothing before its current action ends', () => {
    const c = spawnHerd('pork', BOX, 4)[0]
    c.untilSec = 10
    const copy = { ...c }
    stepCritter(c, BOX, 5, () => 0, true)
    expect(c).toEqual(copy)
  })
})

describe('critterPos', () => {
  it('critterPos interpolates halfway at mid-walk', () => {
    // rand 0 picks a walk, to the box's far left/top corner of the step range.
    const c = spawnHerd('pork', BOX, 5)[0]
    Object.assign(c, { x: 80, y: 80, untilSec: 0 })
    stepCritter(c, BOX, 0, () => 0, true)
    expect(c.mode).toBe('walk')
    const mid = (c.startSec + c.untilSec) / 2
    const p = critterPos(c, mid)
    expect(p.x).toBeCloseTo((c.fromX + c.x) / 2)
    expect(p.y).toBeCloseTo((c.fromY + c.y) / 2)
    expect(critterPos(c, c.untilSec + 1)).toEqual({ x: c.x, y: c.y })
  })
})
