import { describe, expect, it } from 'vitest'
import { CLOUD_PUSH_SEC, CloudSync, createMemoryBackend, toDoc, type CloudBackend } from '../../src/app/cloudSync'
import { serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'

const raw = () => serialize(createInitialState(1_000, 7))

describe('toDoc', () => {
  it('reads v, lifetimeEarned and savedAt from the raw save', () => {
    const r = raw()
    const parsed = JSON.parse(r)
    const doc = toDoc(r, 'dev')
    expect(doc).toEqual({ blob: r, v: parsed.v, lifetimeEarned: parsed.data.lifetimeEarned, savedAt: parsed.data.lastSavedAt, device: 'dev' })
  })
})

describe('CloudSync', () => {
  it('does nothing without a uid', async () => {
    const b = createMemoryBackend()
    const s = new CloudSync(b, raw, 'dev', () => 5)
    expect(await s.flush()).toBe(false)
    expect(b.docs.size).toBe(0)
  })

  it('pushes after CLOUD_PUSH_SEC of ticks', async () => {
    const b = createMemoryBackend()
    const s = new CloudSync(b, raw, 'dev', () => 5)
    s.uid = 'u1'
    s.tick(CLOUD_PUSH_SEC - 1)
    await Promise.resolve()
    expect(b.docs.size).toBe(0)
    s.tick(1)
    await new Promise((r) => setTimeout(r, 0))
    expect(b.docs.get('u1')?.blob).toBe(raw())
    expect(s.lastSyncedAt).toBe(5)
  })

  it('accumulates up to the cap while signed out, then pushes on the next tick', async () => {
    const b = createMemoryBackend()
    const s = new CloudSync(b, raw, 'dev', () => 5)
    s.tick(10_000)
    s.uid = 'u1'
    s.tick(0.1)
    await new Promise((r) => setTimeout(r, 0))
    expect(b.docs.has('u1')).toBe(true)
  })

  it('keeps pending on failure and clears it on a later success', async () => {
    const bad: CloudBackend = { fetch: async () => null, push: async () => { throw new Error('offline') } }
    const s = new CloudSync(bad, raw, 'dev', () => 5)
    s.uid = 'u1'
    expect(await s.flush()).toBe(false)
    expect(s.pending).toBe(true)
    const good = createMemoryBackend()
    ;(s as unknown as { backend: CloudBackend }).backend = good
    expect(await s.flush()).toBe(true)
    expect(s.pending).toBe(false)
  })

  it('markDirty sets pending', () => {
    const s = new CloudSync(createMemoryBackend(), raw, 'dev', () => 5)
    s.markDirty()
    expect(s.pending).toBe(true)
  })

  it('coalesces concurrent flushes into one follow-up push of the newest save', async () => {
    const pushed: string[] = []
    const backend: CloudBackend = {
      fetch: async () => null,
      push: async (_u, d) => { pushed.push(d.blob); await new Promise((r) => setTimeout(r, 5)) },
    }
    let cur = 'a'
    const getRaw = () => JSON.stringify({ v: 1, data: { lifetimeEarned: cur, lastSavedAt: 1 } })
    const s = new CloudSync(backend, getRaw, 'dev', () => 5)
    s.uid = 'u1'
    const p1 = s.flush()
    cur = 'b'
    const p2 = s.flush()
    cur = 'c'
    const p3 = s.flush()
    expect(await Promise.all([p1, p2, p3])).toEqual([true, true, true])
    expect(pushed.length).toBe(2)
    expect(JSON.parse(pushed[1]).data.lifetimeEarned).toBe('c')
  })
})
