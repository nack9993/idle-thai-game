import { describe, expect, it } from 'vitest'
import { CLOUD_PUSH_SEC, CloudSync, createMemoryBackend, toDoc, type CloudBackend } from '../../src/app/cloudSync'
import { serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'

function countingBackend(opts: { fail?: () => boolean; delayMs?: number } = {}) {
  const stats = { pushes: 0, active: 0, maxActive: 0, blobs: [] as string[] }
  const backend: CloudBackend = {
    remove: async () => {},
    fetch: async () => null,
    push: async (_u, d) => {
      stats.pushes++
      stats.active++
      stats.maxActive = Math.max(stats.maxActive, stats.active)
      try {
        if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs))
        if (opts.fail?.()) throw new Error('offline')
        stats.blobs.push(d.blob)
      } finally {
        stats.active--
      }
    },
  }
  return { backend, stats }
}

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

  it('does not push while paused, and pushes again once resumed', async () => {
    const b = createMemoryBackend()
    const s = new CloudSync(b, raw, 'dev', () => 5)
    s.uid = 'u1'
    s.paused = true
    s.tick(CLOUD_PUSH_SEC)
    expect(await s.flush()).toBe(false)
    expect(b.docs.size).toBe(0)
    s.paused = false
    expect(await s.flush()).toBe(true)
    expect(b.docs.size).toBe(1)
  })

  it('a follow-up queued before a pause does not push', async () => {
    const { backend, stats } = countingBackend({ delayMs: 5 })
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    const first = s.flush()
    const second = s.flush()
    s.paused = true
    s.uid = 'u2'
    await Promise.all([first, second])
    expect(stats.pushes).toBe(1)
  })

  it('pushes after CLOUD_PUSH_SEC of ticks', async () => {
    const { backend, stats } = countingBackend()
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    s.tick(CLOUD_PUSH_SEC - 1)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(0)
    s.tick(1)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(1)
    expect(stats.blobs[0]).toBe(raw())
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
    let failing = true
    const { backend } = countingBackend({ fail: () => failing })
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    expect(await s.flush()).toBe(false)
    expect(s.pending).toBe(true)
    failing = false
    expect(await s.flush()).toBe(true)
    expect(s.pending).toBe(false)
  })

  it('never pushes from tick while uid is null', async () => {
    const { backend, stats } = countingBackend()
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    for (let i = 0; i < 5; i++) s.tick(CLOUD_PUSH_SEC)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(0)
  })

  it('resets the accumulator after a failed triggered push', async () => {
    const { backend, stats } = countingBackend({ fail: () => true })
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    s.tick(CLOUD_PUSH_SEC)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(1)
    s.tick(CLOUD_PUSH_SEC - 1)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(1)
    s.tick(1)
    await new Promise((r) => setTimeout(r, 0))
    expect(stats.pushes).toBe(2)
  })

  it('never overlaps pushes when flush is called right after a settled push', async () => {
    const { backend, stats } = countingBackend({ delayMs: 5 })
    const s = new CloudSync(backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    const p1 = s.flush()
    // Registered before the follow-up exists, so it runs first when p1 settles.
    const p3 = p1.then(() => s.flush())
    const p2 = s.flush()
    await Promise.all([p2, p3])
    expect(stats.maxActive).toBe(1)
  })

  it('markDirty sets pending', () => {
    const s = new CloudSync(createMemoryBackend(), raw, 'dev', () => 5)
    s.markDirty()
    expect(s.pending).toBe(true)
  })

  it('coalesces concurrent flushes into one follow-up push of the newest save', async () => {
    const pushed: string[] = []
    const backend: CloudBackend = {
      remove: async () => {},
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

describe('CloudSync account switch during a push', () => {
  for (const next of ['u2', null] as const) {
    it(`does not record a base for the old uid when the uid became ${next}`, async () => {
      let release!: () => void
      const gate = new Promise<void>((r) => (release = r))
      const b = createMemoryBackend()
      const backend: CloudBackend = {
        remove: async () => {},
        fetch: b.fetch,
        push: async (u, d) => {
          await gate
          await b.push(u, d)
        },
      }
      const pushed: [string, string][] = []
      const s = new CloudSync(backend, raw, 'dev', () => 5, (u, blob) => pushed.push([u, blob]))
      s.uid = 'u1'
      const p = s.flush()
      s.uid = next
      release()
      expect(await p).toBe(true)
      expect(pushed).toEqual([])
      expect(s.lastSyncedAt).toBeNull()
    })
  }
})

describe('CloudSync arm epoch', () => {
  function gated() {
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const b = createMemoryBackend()
    const backend: CloudBackend = {
      remove: async () => {},
      fetch: b.fetch,
      push: async (u, d) => {
        await gate
        await b.push(u, d)
      },
    }
    return { backend, release: () => release() }
  }

  it('records no base when the same uid was disarmed and re-armed during the push', async () => {
    const g = gated()
    const pushed: string[] = []
    const s = new CloudSync(g.backend, raw, 'dev', () => 5, (u) => pushed.push(u))
    s.uid = 'u1'
    const p = s.flush()
    s.uid = null
    s.uid = 'u1'
    g.release()
    expect(await p).toBe(true)
    expect(pushed).toEqual([])
  })

  it('records no base when paused during the push', async () => {
    const g = gated()
    const pushed: string[] = []
    const s = new CloudSync(g.backend, raw, 'dev', () => 5, (u) => pushed.push(u))
    s.uid = 'u1'
    const p = s.flush()
    s.paused = true
    g.release()
    await p
    expect(pushed).toEqual([])
  })

  it('settled() is null when idle', () => {
    expect(new CloudSync(createMemoryBackend(), raw, 'dev', () => 5).settled()).toBeNull()
  })

  it('settled() waits for the in-flight push', async () => {
    const g = gated()
    const s = new CloudSync(g.backend, raw, 'dev', () => 5)
    s.uid = 'u1'
    void s.flush()
    let done = false
    const w = s.settled()!.then(() => (done = true))
    await new Promise((r) => setTimeout(r, 0))
    expect(done).toBe(false)
    g.release()
    await w
    expect(done).toBe(true)
  })
})

describe('createMemoryBackend.remove', () => {
  it('deletes the doc and is a no-op when it is missing', async () => {
    const b = createMemoryBackend()
    b.docs.set('u1', toDoc(serialize(createInitialState(1, 1)), 'dev'))
    await b.remove('u1')
    await b.remove('u1')
    expect(b.docs.has('u1')).toBe(false)
  })
})
