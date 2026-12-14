import { describe, expect, it } from 'vitest'
import { arcPoint, FLIGHT_LIFT, squash, SQUASH_SEC } from '../../src/render/serveFx'

describe('squash', () => {
  it('rests at 1 before and after', () => {
    expect(squash(0)).toEqual({ x: 1, y: 1 })
    expect(squash(SQUASH_SEC)).toEqual({ x: 1, y: 1 })
  })

  it('presses down first, then springs up past rest', () => {
    const press = squash(SQUASH_SEC * 0.25)
    expect(press.y).toBeLessThan(1)
    expect(press.x).toBeGreaterThan(1)
    const spring = squash(SQUASH_SEC * 0.75)
    expect(spring.y).toBeGreaterThan(1)
  })
})

describe('arcPoint', () => {
  const from = { x: 0, y: 0 }
  const to = { x: 40, y: 20 }

  it('starts and ends on the endpoints', () => {
    expect(arcPoint(from, to, 0)).toEqual(from)
    expect(arcPoint(from, to, 1)).toEqual(to)
  })

  it('rises above the straight line mid-flight', () => {
    // Eased progress hits 0.5 at t = 1 - sqrt(0.5); the lift peaks there.
    const mid = arcPoint(from, to, 1 - Math.SQRT1_2)
    expect(mid.y).toBeCloseTo(10 - FLIGHT_LIFT)
  })

  it('clamps t outside 0..1', () => {
    expect(arcPoint(from, to, 2)).toEqual(to)
  })
})
