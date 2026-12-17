import { describe, expect, it } from 'vitest'
import { createStarterOffer, OFFER_PLAY_SEC, STARTER_OFFER_KEY } from '../../src/app/starterOffer'
import { grantPerk } from '../../src/core/perks'
import { createInitialState } from '../../src/core/state'
import { createMemoryStore } from '../../src/platform/storage'

async function setup(store = createMemoryStore()) {
  const s = createInitialState(0)
  const offer = createStarterOffer({ state: () => s, store })
  await offer.load()
  return { s, store, offer }
}

describe('starter offer', () => {
  it('waits for 30 minutes of play', async () => {
    const { offer } = await setup()
    expect(offer.tick(OFFER_PLAY_SEC - 1, true)).toBe(false)
    expect(offer.tick(1, true)).toBe(true)
  })

  it('comes right after the first move', async () => {
    const { s, offer } = await setup()
    s.locationIndex = 1
    expect(offer.tick(0.1, true)).toBe(true)
  })

  it('holds until the screen is clear, without counting that time', async () => {
    const { s, offer } = await setup()
    expect(offer.tick(OFFER_PLAY_SEC, false)).toBe(false)
    expect(offer.tick(1, true)).toBe(false)
    s.locationIndex = 1
    expect(offer.tick(1, false)).toBe(false)
    expect(offer.tick(1, true)).toBe(true)
  })

  it('shows once, also after a restart', async () => {
    const { s, store, offer } = await setup()
    s.locationIndex = 1
    offer.tick(1, true)
    expect(offer.tick(1, true)).toBe(false)
    const again = await setup(store)
    again.s.locationIndex = 1
    expect(again.offer.tick(1, true)).toBe(false)
  })

  it('never shows to an owner', async () => {
    const { s, offer } = await setup()
    grantPerk(s, 'starter')
    expect(offer.tick(OFFER_PLAY_SEC, true)).toBe(false)
  })

  it('remembers play time across restarts', async () => {
    const { store, offer } = await setup()
    offer.tick(OFFER_PLAY_SEC - 60, true)
    const again = await setup(store)
    expect(again.offer.tick(60, true)).toBe(true)
  })

  it('reads a damaged value as no play time', async () => {
    const store = createMemoryStore()
    await store.set(STARTER_OFFER_KEY, 'banana')
    const { offer } = await setup(store)
    expect(offer.tick(1, true)).toBe(false)
  })
})
