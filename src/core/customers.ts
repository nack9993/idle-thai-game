import { nextRandom } from './rng'

export type ArchetypeId = 'office' | 'student' | 'local' | 'foodie' | 'family'

/** A kind of customer: who they are and how often they come. Looks and idle behaviour live in render. */
export interface ArchetypeDef {
  id: ArchetypeId
  nameTh: string
  nameEn: string
  /** Relative spawn weight. */
  weight: number
  /** What they like. Data only for now; regulars and reactions read it later. */
  favoriteTags: readonly string[]
}

export const ARCHETYPES: readonly ArchetypeDef[] = [
  { id: 'office', nameTh: 'พนักงานออฟฟิศ', nameEn: 'Office Worker', weight: 25, favoriteTags: ['quick'] },
  { id: 'student', nameTh: 'นักเรียน', nameEn: 'Student', weight: 25, favoriteTags: ['cheap'] },
  { id: 'local', nameTh: 'คนแถวนี้', nameEn: 'Local Resident', weight: 25, favoriteTags: ['popular'] },
  { id: 'foodie', nameTh: 'สายกิน', nameEn: 'Food Lover', weight: 15, favoriteTags: ['variety', 'special'] },
  { id: 'family', nameTh: 'ครอบครัว', nameEn: 'Family', weight: 10, favoriteTags: ['sharing'] },
]

export const ARCHETYPE_IDS: readonly ArchetypeId[] = ARCHETYPES.map((a) => a.id)

const TOTAL_WEIGHT = ARCHETYPES.reduce((sum, a) => sum + a.weight, 0)

/** Weighted archetype for a roll in [0, 1). */
export function pickArchetype(r: number): ArchetypeId {
  let left = r * TOTAL_WEIGHT
  for (const a of ARCHETYPES) {
    left -= a.weight
    if (left < 0) return a.id
  }
  return ARCHETYPES[ARCHETYPES.length - 1].id
}

export interface CustomerIdentity {
  archetype: ArchetypeId
  /** uint32 that picks the look within the archetype; stable for the customer's whole visit. */
  appearanceSeed: number
}

/**
 * Who customer `customerId` is, from a side stream of the game's seed. It never
 * advances the main seed, so which dish customers order stays exactly as before.
 */
export function customerIdentity(rngSeed: number, customerId: number): CustomerIdentity {
  const [r, s1] = nextRandom((rngSeed ^ Math.imul(customerId, 0x9e3779b1)) >>> 0)
  const [look] = nextRandom(s1)
  return { archetype: pickArchetype(r), appearanceSeed: Math.floor(look * 4294967296) >>> 0 }
}

export function isArchetypeId(x: unknown): x is ArchetypeId {
  return typeof x === 'string' && (ARCHETYPE_IDS as readonly string[]).includes(x)
}
