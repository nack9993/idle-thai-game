import { describe, expect, it } from 'vitest'
import { buyStationLevel, markAlbumSeen, prestige } from '../../src/core/actions'
import { ALBUM_BONUS, CHARACTER_IDS, CHARACTERS, customerIdentity, STARTER_CHARACTERS, unlocksFor } from '../../src/core/customers'
import { LOCATIONS, STEP_SEC } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { albumMultiplier, globalMultiplier } from '../../src/core/economy'
import { checksum, deserialize, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import { serve, tick } from '../../src/core/tick'
import type { GameEvent, GameState } from '../../src/core/types'

function run(s: GameState, sec: number): GameEvent[] {
  const events: GameEvent[] = []
  for (let t = 0; t < sec; t += STEP_SEC) events.push(...tick(s, STEP_SEC))
  return events
}

/** A save as an older build wrote it: no album, no character on queued customers. */
function legacySave(s: GameState): string {
  const data = JSON.parse(serialize(s)).data
  delete data.album
  for (const c of data.queue) delete c.character
  const json = JSON.stringify(data)
  return `{"v":1,"sum":"${checksum(json)}","data":${json}}`
}

describe('customer album', () => {
  it('gives every character exactly one unlock, two of them from the start', () => {
    expect(STARTER_CHARACTERS).toEqual(['officeMan', 'schoolBoy'])
    const fromDishes = LOCATIONS.flatMap((_, loc) => ['moo-ping', 'som-tam', 'pad-thai', 'kuay-tiew', 'cha-thai'].flatMap((st) => unlocksFor(loc, st as never)))
    expect([...fromDishes].sort()).toEqual([...CHARACTER_IDS].sort())
  })

  it('starts a new game with only the starters met', () => {
    const s = createInitialState(0)
    expect(s.album.met).toEqual(['officeMan', 'schoolBoy'])
    expect(s.album.unseen).toEqual([])
  })

  it('only spawns characters that have been met', () => {
    const met = ['officeMan', 'schoolBoy'] as const
    for (let id = 1; id <= 500; id++) expect(met).toContain(customerIdentity(7, id, met).character)
  })

  it('keeps archetype odds when everyone is met', () => {
    const n = 20000
    const counts: Record<string, number> = {}
    for (let id = 1; id <= n; id++) {
      const a = customerIdentity(42, id).archetype
      counts[a] = (counts[a] ?? 0) + 1
    }
    expect(counts.office / n).toBeCloseTo(0.25, 1)
    expect(counts.family / n).toBeCloseTo(0.1, 1)
  })

  it('gives each character an archetype it belongs to', () => {
    for (let id = 1; id <= 500; id++) {
      const c = customerIdentity(3, id)
      expect(CHARACTERS[c.character].archetypes).toContain(c.archetype)
    }
  })

  it('meets grandma when som-tam opens in the alley, once', () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    expect(buyStationLevel(s, 'som-tam')).toBe(true)
    expect(s.album.met).toContain('grandma')
    expect(s.album.unseen).toEqual(['grandma'])
    buyStationLevel(s, 'som-tam')
    expect(s.album.met.filter((c) => c === 'grandma')).toHaveLength(1)
  })

  it('sends a newly met character as the next customer, ordering the dish that brought them', () => {
    const s = createInitialState(0, 11)
    s.cash = D(1e6)
    buyStationLevel(s, 'som-tam')
    const arrived = run(s, 60).filter((e) => e.type === 'customerArrived')
    expect(arrived.length).toBeGreaterThan(0)
    const first = arrived[0] as Extract<GameEvent, { type: 'customerArrived' }>
    expect(first.customer.character).toBe('grandma')
    expect(first.customer.stationId).toBe('som-tam')
  })

  it('emits customerMet and counts the dish the first time a character is served', () => {
    const s = createInitialState(0, 11)
    s.queue = [{ id: 99, stationId: 'moo-ping', character: 'officeMan', archetype: 'office', appearanceSeed: 1, waitedSec: 0, walkInSec: 0 }]
    s.stations['moo-ping'].readyFor = 99
    const events = serve(s, 'moo-ping')
    expect(events).toContainEqual({ type: 'customerMet', character: 'officeMan' })
    expect(s.album.served.officeMan).toBe(1)
    s.queue = [{ id: 100, stationId: 'moo-ping', character: 'officeMan', archetype: 'office', appearanceSeed: 1, waitedSec: 0, walkInSec: 0 }]
    s.stations['moo-ping'].readyFor = 100
    expect(serve(s, 'moo-ping').some((e) => e.type === 'customerMet')).toBe(false)
    expect(s.album.served.officeMan).toBe(2)
  })

  it('clears the new marks once the album is opened', () => {
    const s = createInitialState(0)
    s.cash = D(1e6)
    buyStationLevel(s, 'som-tam')
    markAlbumSeen(s)
    expect(s.album.unseen).toEqual([])
  })

  it('keeps the album across a move, and does not unlock alley characters again in the market', () => {
    const s = createInitialState(0)
    s.cash = D(1e9)
    buyStationLevel(s, 'som-tam')
    s.runEarned = D(LOCATIONS[1].leaseCost)
    s.cash = D(LOCATIONS[1].leaseCost)
    expect(prestige(s, 0)).toBe(true)
    expect(s.album.met).toContain('grandma')
    s.cash = D(1e9)
    buyStationLevel(s, 'som-tam')
    expect(s.album.met).toContain('schoolGirl')
    expect(s.album.met.filter((c) => c === 'grandma')).toHaveLength(1)
  })

  it('adds a small income bonus per character met by opening a dish, none for the starters', () => {
    const s = createInitialState(0)
    expect(albumMultiplier(s)).toBe(1)
    const base = globalMultiplier(s)
    s.album.met = [...CHARACTER_IDS]
    expect(albumMultiplier(s)).toBeCloseTo(1 + ALBUM_BONUS * 7, 9)
    expect(globalMultiplier(s).div(base).toNumber()).toBeCloseTo(1 + ALBUM_BONUS * 7, 6)
  })

  it('gives an old alley save the characters of the dishes it has open, already served', () => {
    const s = createInitialState(0, 5)
    s.stations['som-tam'].level = 3
    s.stations['pad-thai'].level = 1
    const back = deserialize(legacySave(s))!
    expect([...back.album.met].sort()).toEqual(['grandma', 'officeMan', 'schoolBoy', 'uniGirl'])
    expect(back.album.unseen).toEqual([])
    expect(back.album.served.grandma).toBe(1)
  })

  it('gives an old market save every alley character', () => {
    const s = createInitialState(0, 5)
    s.locationIndex = 1
    const back = deserialize(legacySave(s))!
    for (const c of ['officeMan', 'schoolBoy', 'grandma', 'uniGirl', 'momKid', 'capGuy'] as const) expect(back.album.met).toContain(c)
    expect(back.album.met).not.toContain('thaiGirl')
  })

  it('gives queued customers of an old save a character of their archetype', () => {
    const s = createInitialState(0, 5)
    run(s, 30)
    expect(s.queue.length).toBeGreaterThan(0)
    const back = deserialize(legacySave(s))!
    for (const c of back.queue) expect(CHARACTERS[c.character].archetypes).toContain(c.archetype)
  })

  it('rejects a save whose album names an unknown character', () => {
    const s = createInitialState(0)
    const data = JSON.parse(serialize(s)).data
    data.album.met.push('pirate')
    const json = JSON.stringify(data)
    expect(deserialize(`{"v":1,"sum":"${checksum(json)}","data":${json}}`)).toBeNull()
  })
})
