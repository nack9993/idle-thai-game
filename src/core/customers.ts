import { nextRandom } from './rng'
import type { StationId } from './types'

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

/** The customers drawn as sprite sheets. Each is met once, by opening a dish, and stays in the album. */
export const CHARACTER_IDS = [
  'officeMan', 'schoolBoy', 'grandma', 'uniGirl', 'momKid', 'capGuy', 'schoolGirl', 'uniBoy', 'thaiGirl',
] as const
export type CharacterId = (typeof CHARACTER_IDS)[number]

export interface CharacterDef {
  id: CharacterId
  /** Archetypes they show up as; capGuy is both a local and a foodie. */
  archetypes: readonly ArchetypeId[]
  /** Met the first time this dish slot opens at this location. Starters: location 0, moo-ping. */
  unlock: { location: number; station: StationId }
}

const def = (id: CharacterId, archetypes: ArchetypeId[], location: number, station: StationId): CharacterDef => ({
  id, archetypes, unlock: { location, station },
})

export const CHARACTERS: Record<CharacterId, CharacterDef> = {
  officeMan: def('officeMan', ['office'], 0, 'moo-ping'),
  schoolBoy: def('schoolBoy', ['student'], 0, 'moo-ping'),
  grandma: def('grandma', ['local'], 0, 'som-tam'),
  uniGirl: def('uniGirl', ['student'], 0, 'pad-thai'),
  momKid: def('momKid', ['family'], 0, 'kuay-tiew'),
  capGuy: def('capGuy', ['local', 'foodie'], 0, 'cha-thai'),
  schoolGirl: def('schoolGirl', ['student'], 1, 'som-tam'),
  uniBoy: def('uniBoy', ['student'], 1, 'pad-thai'),
  thaiGirl: def('thaiGirl', ['foodie'], 1, 'cha-thai'),
}

/** Income bonus for each character in the album. */
export const ALBUM_BONUS = 0.02

/** Characters met when `station` first opens at `location`. */
export function unlocksFor(location: number, station: StationId): CharacterId[] {
  return CHARACTER_IDS.filter((id) => CHARACTERS[id].unlock.location === location && CHARACTERS[id].unlock.station === station)
}

/** Met at the start of every new game: moo-ping in the alley is open from the first second. */
export const STARTER_CHARACTERS: readonly CharacterId[] = unlocksFor(0, 'moo-ping')

const ARCHETYPE_WEIGHT = Object.fromEntries(ARCHETYPES.map((a) => [a.id, a.weight])) as Record<ArchetypeId, number>
const MEMBERS = (a: ArchetypeId) => CHARACTER_IDS.filter((id) => CHARACTERS[id].archetypes.includes(a)).length

/**
 * How often a character comes, split per archetype: each archetype's weight shared by its members.
 * With everyone met, archetypes keep their ARCHETYPES odds.
 */
type Share = { archetype: ArchetypeId; weight: number }
const SHARES = {} as Record<CharacterId, readonly Share[]>
for (const id of CHARACTER_IDS) SHARES[id] = CHARACTERS[id].archetypes.map((a) => ({ archetype: a, weight: ARCHETYPE_WEIGHT[a] / MEMBERS(a) }))

/** Weighted pick of (character, archetype) among the met characters, for a roll in [0, 1). */
export function pickCharacter(r: number, met: readonly CharacterId[]): { character: CharacterId; archetype: ArchetypeId } {
  const pool = met.length > 0 ? met : STARTER_CHARACTERS
  const options = pool.flatMap((character) => SHARES[character].map((s) => ({ character, ...s })))
  let left = r * options.reduce((sum, o) => sum + o.weight, 0)
  for (const o of options) {
    left -= o.weight
    if (left < 0) return { character: o.character, archetype: o.archetype }
  }
  const last = options[options.length - 1]
  return { character: last.character, archetype: last.archetype }
}

/** A character of `archetype`, picked by `seed`; for customers saved before characters existed. */
export function characterOf(archetype: ArchetypeId, seed: number): CharacterId {
  const ids = CHARACTER_IDS.filter((id) => CHARACTERS[id].archetypes.includes(archetype))
  return ids[seed % ids.length]
}

export interface CustomerIdentity {
  character: CharacterId
  archetype: ArchetypeId
  /** uint32 that picks the look within the archetype; stable for the customer's whole visit. */
  appearanceSeed: number
}

/**
 * Who customer `customerId` is, from a side stream of the game's seed, among the characters
 * met so far. It never advances the main seed, so which dish customers order stays as before.
 */
export function customerIdentity(rngSeed: number, customerId: number, met: readonly CharacterId[] = CHARACTER_IDS): CustomerIdentity {
  const [r, s1] = nextRandom((rngSeed ^ Math.imul(customerId, 0x9e3779b1)) >>> 0)
  const [look] = nextRandom(s1)
  return { ...pickCharacter(r, met), appearanceSeed: Math.floor(look * 4294967296) >>> 0 }
}

export function isCharacterId(x: unknown): x is CharacterId {
  return typeof x === 'string' && (CHARACTER_IDS as readonly string[]).includes(x)
}

export function isArchetypeId(x: unknown): x is ArchetypeId {
  return typeof x === 'string' && (ARCHETYPE_IDS as readonly string[]).includes(x)
}
