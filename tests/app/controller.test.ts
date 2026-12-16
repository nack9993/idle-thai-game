import { describe, expect, it } from 'vitest'
import { AUTOSAVE_SEC, CLOUD_BASE_KEY, CORRUPT_KEY, GameController, MAX_STEPS_PER_FRAME, REPLACED_KEY, SAVE_KEY } from '../../src/app/controller'
import { D } from '../../src/core/decimal'
import type { GameState } from '../../src/core/types'
import { checksum, deserialize, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import { createMemoryStore } from '../../src/platform/storage'

function setup(start = 1_000_000) {
  let now = start
  const store = createMemoryStore()
  const clock = { advance: (ms: number) => (now += ms), now: () => now }
  return { store, clock, make: () => new GameController(store, clock.now) }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('GameController.frame', () => {
  it('runs whole fixed steps and carries the remainder', async () => {
    const { make } = setup()
    const c = make()
    await c.load()
    c.frame(0.35)
    expect(c.stepCount).toBe(3)
    c.frame(0.05)
    expect(c.stepCount).toBe(4)
  })

  it('caps a huge frame at MAX_STEPS_PER_FRAME and drops the backlog', async () => {
    const { make } = setup()
    const c = make()
    await c.load()
    c.frame(90)
    expect(c.stepCount).toBe(MAX_STEPS_PER_FRAME)
    c.frame(0.1)
    expect(c.stepCount).toBe(MAX_STEPS_PER_FRAME + 1)
  })

  it('autosaves after AUTOSAVE_SEC of play', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    expect(await store.get(SAVE_KEY)).toBeNull()
    for (let i = 0; i < AUTOSAVE_SEC * 10; i++) c.frame(0.1)
    await flush()
    const raw = await store.get(SAVE_KEY)
    expect(raw).not.toBeNull()
    expect(deserialize(raw!)).not.toBeNull()
  })
})

describe('GameController.load', () => {
  it('starts fresh and quarantines a corrupt save', async () => {
    const { make, store } = setup()
    await store.set(SAVE_KEY, 'garbage')
    const c = make()
    const { offline } = await c.load()
    expect(offline.seconds).toBe(0)
    expect(c.state.stations['moo-ping'].level).toBe(1)
    expect(await store.get(CORRUPT_KEY)).toBe('garbage')
  })

  it('credits offline time since the last save', async () => {
    const { make, clock } = setup()
    const a = make()
    await a.load()
    a.dispatch((s) => {
      s.shopName = 'ร้านใหม่'
      s.hasManager = true
      s.stations['moo-ping'].hasChef = true
    })
    await a.save()
    clock.advance(100_000)
    const b = make()
    const { offline } = await b.load()
    expect(offline.seconds).toBe(100)
    expect(offline.earned.gt(0)).toBe(true)
  })
})

describe('GameController new game flag and reset', () => {
  it('reports isNew only when there is no usable save', async () => {
    const { make } = setup()
    const a = make()
    expect((await a.load()).isNew).toBe(true)
    a.dispatch((s) => void (s.shopName = 'ร้านใหม่'))
    await a.save()
    expect((await make().load()).isNew).toBe(false)
  })

  it('still counts as new after a save from the title screen, with a fresh clock', async () => {
    const { make, clock } = setup()
    const a = make()
    await a.load()
    for (let i = 0; i < 300; i++) a.frame(0.1)
    await a.save()
    clock.advance(3 * 86_400_000)
    const b = make()
    const r = await b.load()
    expect(r.isNew).toBe(true)
    expect(r.offline.earned.eq(0)).toBe(true)
    expect(b.state.worldTimeSec).toBe(0)
  })

  it('is no longer new once the shop is named or has earned', async () => {
    for (const play of [(s: GameState) => void (s.shopName = 'ร้านใหม่'), (s: GameState) => void (s.lifetimeEarned = D(1))]) {
      const { make } = setup()
      const a = make()
      await a.load()
      a.dispatch(play)
      await a.save()
      expect((await make().load()).isNew).toBe(false)
    }
  })

  it('reports isNew for a corrupt save', async () => {
    const { make, store } = setup()
    await store.set(SAVE_KEY, 'garbage')
    expect((await make().load()).isNew).toBe(true)
  })

  it('reset wipes progress and saves the fresh state', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    c.dispatch((s) => {
      s.stars = 40
      s.locationIndex = 2
      s.hasManager = true
    })
    await c.save()
    await c.reset()
    expect(c.state.stars).toBe(0)
    expect(c.state.locationIndex).toBe(0)
    expect(c.state.hasManager).toBe(false)
    expect(c.state.cash.eq(make().state.cash)).toBe(true)
    const saved = deserialize((await store.get(SAVE_KEY))!)
    expect(saved?.stars).toBe(0)
    expect(saved?.locationIndex).toBe(0)
  })
})

describe('GameController.replaceState', () => {
  it('swaps in the other save and keeps the old one', async () => {
    const { make, store, clock } = setup()
    const c = make()
    await c.load()
    c.dispatch((s) => {
      s.stars = 3
    })
    const other = createInitialState(clock.now(), 7)
    other.stars = 9
    expect(await c.replaceState(serialize(other))).toBe(true)
    expect(c.state.stars).toBe(9)
    expect(deserialize((await store.get(REPLACED_KEY))!)?.stars).toBe(3)
    expect(deserialize((await store.get(SAVE_KEY))!)?.stars).toBe(9)
  })

  it('rejects an invalid save and changes nothing', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    c.dispatch((s) => {
      s.stars = 3
    })
    expect(await c.replaceState('bad')).toBe(false)
    expect(c.state.stars).toBe(3)
    expect(await store.get(REPLACED_KEY)).toBeNull()
  })

  it('serialized and backupReplaced', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    expect(deserialize(c.serialized())?.stars).toBe(c.state.stars)
    await c.backupReplaced('raw')
    expect(await store.get(REPLACED_KEY)).toBe('raw')
  })
})

describe('GameController reset backup', () => {
  it('keeps the erased save under REPLACED_KEY', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    c.dispatch((s) => {
      s.stars = 40
    })
    const old = c.serialized()
    await c.reset()
    expect(await store.get(REPLACED_KEY)).toBe(old)
  })
})

describe('GameController cloud base', () => {
  const BASE = JSON.stringify({ uid: 'u1', sum: 'abc' })

  it('reset clears the base', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    await c.writeCloudBase('u1', c.serialized())
    expect(await c.readCloudBase()).toEqual({ uid: 'u1', sum: checksum(c.serialized()) })
    await c.reset()
    expect(await c.readCloudBase()).toBeNull()
    expect(await store.get(CLOUD_BASE_KEY)).toBe('null')
  })

  it('load of a corrupt save clears the base', async () => {
    const { make, store } = setup()
    await store.set(SAVE_KEY, 'garbage')
    await store.set(CLOUD_BASE_KEY, BASE)
    const c = make()
    expect((await c.load()).isNew).toBe(true)
    expect(await c.readCloudBase()).toBeNull()
  })

  it('load of a valid save keeps the base', async () => {
    const { make, store } = setup()
    const a = make()
    await a.load()
    a.dispatch((s) => void (s.shopName = 'ร้านใหม่'))
    await a.save()
    await store.set(CLOUD_BASE_KEY, BASE)
    const b = make()
    expect((await b.load()).isNew).toBe(false)
    expect(await b.readCloudBase()).toEqual({ uid: 'u1', sum: 'abc' })
  })

  it('clearCloudBase swallows store errors', async () => {
    const { make, store } = setup()
    const c = make()
    await c.load()
    store.set = async () => {
      throw new Error('quota')
    }
    await expect(c.clearCloudBase()).resolves.toBeUndefined()
  })
})
