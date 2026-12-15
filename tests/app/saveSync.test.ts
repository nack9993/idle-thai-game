import { describe, expect, it } from 'vitest'
import { isFresh, resolve, summarize } from '../../src/app/saveSync'
import { D } from '../../src/core/decimal'
import { serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'

function raw(earned: number, savedAt = 1000, seed = 1): string {
  const s = createInitialState(savedAt, seed)
  s.lifetimeEarned = D(earned)
  s.lastSavedAt = savedAt
  return serialize(s)
}

describe('resolve', () => {
  it('keeps when there is nothing on either side', () => {
    expect(resolve(null, null)).toEqual({ kind: 'keep' })
  })
  it('pushes local when cloud is empty', () => {
    expect(resolve(raw(500), null)).toEqual({ kind: 'useLocal' })
  })
  it('loads cloud when local is empty', () => {
    expect(resolve(null, raw(500))).toEqual({ kind: 'useCloud' })
  })
  it('keeps when local is empty and cloud is invalid', () => {
    expect(resolve(null, 'garbage')).toEqual({ kind: 'keep' })
  })
  it('ignores an invalid cloud save', () => {
    expect(resolve(raw(500), 'garbage')).toEqual({ kind: 'useLocal' })
  })
  it('ignores an invalid local save', () => {
    expect(resolve('garbage', raw(500))).toEqual({ kind: 'useCloud' })
  })
  it('keeps on identical raw strings', () => {
    const r = raw(500)
    expect(resolve(r, r)).toEqual({ kind: 'keep' })
  })
  it('prefers the progressed side over a fresh one', () => {
    expect(resolve(raw(0), raw(5000, 2000, 2))).toEqual({ kind: 'useCloud' })
    expect(resolve(raw(5000), raw(0, 2000, 2))).toEqual({ kind: 'useLocal' })
  })
  it('uses local when both are fresh and different', () => {
    expect(resolve(raw(0, 1000, 1), raw(0, 2000, 2))).toEqual({ kind: 'useLocal' })
  })
  it('asks and recommends the higher lifetimeEarned', () => {
    const cloudWins = resolve(raw(500), raw(9000, 2000, 2))
    expect(cloudWins.kind).toBe('ask')
    if (cloudWins.kind === 'ask') expect(cloudWins.recommend).toBe('cloud')
    const localWins = resolve(raw(9000), raw(500, 2000, 2))
    if (localWins.kind === 'ask') expect(localWins.recommend).toBe('local')
    expect(localWins.kind).toBe('ask')
  })
  it('breaks a lifetimeEarned tie with the later savedAt', () => {
    const a = resolve(raw(500, 1000, 1), raw(500, 2000, 2))
    const b = resolve(raw(500, 3000, 1), raw(500, 2000, 2))
    expect(a.kind === 'ask' && a.recommend).toBe('cloud')
    expect(b.kind === 'ask' && b.recommend).toBe('local')
  })
})

describe('summarize / isFresh', () => {
  it('summarizes a save and rejects garbage', () => {
    const s = summarize(raw(500, 1234))!
    expect(s.savedAt).toBe(1234)
    expect(s.lifetimeEarned.eq(500)).toBe(true)
    expect(s.stars).toBe(0)
    expect(s.locationIndex).toBe(0)
    expect(summarize('garbage')).toBeNull()
  })
  it('treats lifetimeEarned under 100 with no progress as fresh', () => {
    const s = createInitialState(0, 1)
    expect(isFresh(s)).toBe(true)
    s.lifetimeEarned = D(100)
    expect(isFresh(s)).toBe(false)
    s.lifetimeEarned = D(0)
    s.stars = 1
    expect(isFresh(s)).toBe(false)
  })
})
