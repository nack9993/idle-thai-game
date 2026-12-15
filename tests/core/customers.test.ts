import { describe, expect, it } from 'vitest'
import { ARCHETYPE_IDS, ARCHETYPES, customerIdentity, isArchetypeId, pickArchetype } from '../../src/core/customers'

describe('customer archetypes', () => {
  it('defines five archetypes with positive weights', () => {
    expect(ARCHETYPE_IDS).toEqual(['office', 'student', 'local', 'foodie', 'family'])
    for (const a of ARCHETYPES) expect(a.weight).toBeGreaterThan(0)
  })

  it('picks every archetype across the roll range, including the edges', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 1000; i++) seen.add(pickArchetype(i / 1000))
    expect([...seen].sort()).toEqual([...ARCHETYPE_IDS].sort())
    expect(pickArchetype(0)).toBe('office')
    expect(pickArchetype(0.999999)).toBe('family')
  })

  it('spawns archetypes close to their weights', () => {
    const counts = Object.fromEntries(ARCHETYPE_IDS.map((id) => [id, 0])) as Record<string, number>
    const n = 20000
    for (let id = 1; id <= n; id++) counts[customerIdentity(42, id).archetype]++
    const total = ARCHETYPES.reduce((s, a) => s + a.weight, 0)
    for (const a of ARCHETYPES) expect(counts[a.id] / n).toBeCloseTo(a.weight / total, 1)
  })

  it('gives the same identity for the same seed and id', () => {
    expect(customerIdentity(7, 12)).toEqual(customerIdentity(7, 12))
    const { appearanceSeed } = customerIdentity(7, 12)
    expect(Number.isInteger(appearanceSeed) && appearanceSeed >= 0 && appearanceSeed <= 0xffffffff).toBe(true)
  })

  it('varies identity between customers', () => {
    const seeds = new Set<number>()
    for (let id = 1; id <= 50; id++) seeds.add(customerIdentity(7, id).appearanceSeed)
    expect(seeds.size).toBe(50)
  })

  it('recognises archetype ids', () => {
    expect(isArchetypeId('foodie')).toBe(true)
    expect(isArchetypeId('pirate')).toBe(false)
    expect(isArchetypeId(3)).toBe(false)
  })
})
