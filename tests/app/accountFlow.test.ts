import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLOUD_FETCH_TIMEOUT_MS, choose, deleteAccount, linkAccount, reconcile, resetGame, type SyncDeps } from '../../src/app/accountFlow'
import { CLOUD_PUSH_SEC, CloudSync, createMemoryBackend, toDoc, type CloudBackend, type CloudDoc } from '../../src/app/cloudSync'
import { CLOUD_BASE_KEY, GameController, REPLACED_KEY } from '../../src/app/controller'
import { emptyPlots } from '../../src/core/farm'
import { D } from '../../src/core/decimal'
import { CURRENT_SAVE_VERSION, checksum, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import type { Account, AuthPort, Provider } from '../../src/platform/firebase'
import { createMemoryStore, type KeyValueStore } from '../../src/platform/storage'

type MemBackend = CloudBackend & { docs: Map<string, CloudDoc> }
const NOW = 1_000_000
const acct = (uid: string): Account => ({ uid, anonymous: false, provider: 'google', email: null })

function fakeAuth(uid: string | null, link?: { uid: string; switched: boolean }): AuthPort {
  let cur = uid ? acct(uid) : null
  return {
    current: () => cur,
    ready: async () => cur,
    onChange: () => () => {},
    signInAnon: async () => (cur = acct('anon')),
    link: async (_p: Provider) => {
      cur = acct(link!.uid)
      return { account: cur, switched: link!.switched }
    },
    signOut: async () => (cur = acct('anon')),
    reauthenticate: async () => {},
    deleteUser: async () => {
      cur = null
    },
  }
}

function progressed(earned: number, seed = 1) {
  const s = createInitialState(NOW, seed)
  s.stars = 3
  s.locationIndex = 1
  s.farm.plots = emptyPlots(1)
  s.lifetimeEarned = D(earned)
  return serialize(s)
}

async function setup(opts: { local?: string; backend?: MemBackend; auth?: AuthPort; store?: KeyValueStore; now?: number } = {}) {
  const store = opts.store ?? createMemoryStore()
  const now = opts.now ?? NOW
  const controller = new GameController(store, () => now)
  await controller.load()
  if (opts.local) await controller.replaceState(opts.local)
  const backend = opts.backend ?? createMemoryBackend()
  const sync = new CloudSync(backend, () => controller.serialized(), 'dev', () => now, (uid, blob) => void controller.writeCloudBase(uid, blob))
  const deps: SyncDeps = { auth: opts.auth ?? fakeAuth('u1'), backend, controller, sync }
  return { store, controller, backend: backend as MemBackend, sync, deps }
}

afterEach(() => vi.useRealTimers())

describe('reconcile', () => {
  it('does nothing without an account', async () => {
    const { deps, backend, sync } = await setup({ auth: fakeAuth(null) })
    const out = await reconcile(deps)
    expect(out).toEqual({ resolution: { kind: 'keep' }, cloudBlob: null, uid: null })
    expect(sync.uid).toBeNull()
    expect(backend.docs.size).toBe(0)
  })

  it('keeps local and pushes nothing when the fetch never resolves', async () => {
    vi.useFakeTimers()
    const base = createMemoryBackend()
    const hang: MemBackend = { ...base, fetch: () => new Promise(() => {}) }
    const { deps, sync } = await setup({ backend: hang })
    const p = reconcile(deps)
    await vi.advanceTimersByTimeAsync(CLOUD_FETCH_TIMEOUT_MS)
    expect((await p).resolution.kind).toBe('keep')
    expect(sync.uid).toBeNull()
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(base.docs.size).toBe(0)
  })

  it('keeps local and pushes nothing when the fetch rejects', async () => {
    const base = createMemoryBackend()
    const bad: MemBackend = { ...base, fetch: async () => Promise.reject(new Error('offline')) }
    const { deps, sync } = await setup({ backend: bad })
    expect((await reconcile(deps)).resolution.kind).toBe('keep')
    expect(sync.uid).toBeNull()
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(base.docs.size).toBe(0)
  })

  it('never overwrites a cloud save from a newer app version', async () => {
    const { deps, backend, sync } = await setup({ local: progressed(4000) })
    const doc = { ...toDoc(progressed(9000, 2), 'other'), v: 999 }
    backend.docs.set('u1', doc)
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('keep')
    expect(out.cloudTooNew).toBe(true)
    expect(sync.uid).toBeNull()
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(backend.docs.get('u1')).toBe(doc)
  })

  it('treats a garbage blob as missing and overwrites it with local', async () => {
    const { deps, backend, controller } = await setup({ local: progressed(4000) })
    const before = controller.serialized()
    backend.docs.set('u1', { blob: 'garbage', v: CURRENT_SAVE_VERSION, lifetimeEarned: '1', savedAt: 1, device: 'x' })
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('useLocal')
    expect(controller.serialized()).toBe(before)
    expect(backend.docs.get('u1')?.blob).toBe(before)
  })

  it('uses the cloud save when local is fresh, backing up the old local', async () => {
    const { deps, backend, controller, store } = await setup()
    const oldLocal = controller.serialized()
    const cloud = progressed(5000)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('useCloud')
    expect(controller.state.lifetimeEarned.eq(D(5000))).toBe(true)
    expect(await store.get(REPLACED_KEY)).toBe(oldLocal)
  })

  it('pushes local when the cloud is empty', async () => {
    const { deps, backend, controller } = await setup({ local: progressed(5000) })
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('useLocal')
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
  })

  it('asks when both progressed, pushes nothing and pauses the sync', async () => {
    const { deps, backend, sync } = await setup({ local: progressed(4000, 1) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', doc)
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('ask')
    expect(out.cloudBlob).toBe(doc.blob)
    expect(backend.docs.get('u1')).toBe(doc)
    expect(sync.uid).toBe('u1')
    expect(sync.paused).toBe(true)
    sync.tick(1000)
    await sync.flush()
    expect(backend.docs.get('u1')).toBe(doc)
  })
})

describe('reconcile races', () => {
  it('ignores a stale reconcile that settles after the account switched', async () => {
    const base = createMemoryBackend()
    let release!: (d: CloudDoc | null) => void
    const staleDoc = toDoc(progressed(7000, 3), 'other')
    const slowAnon: MemBackend = {
      ...base,
      fetch: (uid) => (uid === 'anon' ? new Promise((r) => (release = r)) : base.fetch(uid)),
    }
    const { deps, sync, controller } = await setup({ backend: slowAnon, auth: fakeAuth('anon', { uid: 'u2', switched: true }) })
    await deps.auth.signInAnon()
    const a = reconcile(deps)
    await deps.auth.link('google')
    base.docs.set('u2', toDoc(progressed(5000, 4), 'other'))
    await reconcile(deps)
    expect(sync.uid).toBe('u2')
    release(staleDoc)
    expect((await a).resolution.kind).toBe('keep')
    expect(sync.uid).toBe('u2')
    expect(controller.state.lifetimeEarned.eq(D(5000))).toBe(true)
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(base.docs.has('anon')).toBe(false)
  })

  it('of two overlapping reconciles for the same uid, only the latest applies', async () => {
    const base = createMemoryBackend()
    const releases: ((d: CloudDoc | null) => void)[] = []
    const slow: MemBackend = { ...base, fetch: () => new Promise((r) => releases.push(r)) }
    const { deps, sync, controller } = await setup({ backend: slow })
    const first = reconcile(deps)
    const second = reconcile(deps)
    releases[1](toDoc(progressed(5000, 4), 'other'))
    expect((await second).resolution.kind).toBe('useCloud')
    expect(sync.uid).toBe('u1')
    releases[0](toDoc(progressed(7000, 3), 'other'))
    const out = await first
    expect(out.resolution.kind).toBe('keep')
    expect(out.uid).toBe('u1')
    expect(controller.state.lifetimeEarned.eq(D(5000))).toBe(true)
    expect(sync.uid).toBe('u1')
  })

  it('clears a stale pause when a later reconcile resolves without asking', async () => {
    const { deps, backend, sync } = await setup({ local: progressed(4000, 1) })
    sync.paused = true
    backend.docs.set('u1', toDoc(progressed(4000, 1), 'other'))
    await reconcile(deps)
    expect(sync.paused).toBe(false)
  })

  it('disarms the sync when there is no account', async () => {
    const { deps, sync } = await setup({ auth: fakeAuth(null) })
    sync.uid = 'old'
    await reconcile(deps)
    expect(sync.uid).toBeNull()
  })
})

describe('linkAccount', () => {
  it('flushes and keeps when the uid did not change', async () => {
    const { deps, backend, controller } = await setup({ local: progressed(4000), auth: fakeAuth('anon', { uid: 'anon', switched: false }) })
    await reconcile(deps)
    backend.docs.clear()
    const out = await linkAccount('google', deps)
    expect(out).toEqual({ resolution: { kind: 'keep' }, cloudBlob: null, uid: 'anon' })
    expect(deps.sync.uid).toBe('anon')
    expect(backend.docs.get('anon')?.blob).toBe(controller.serialized())
  })

  it('asks instead of overwriting when switched to an account with progress', async () => {
    const { deps, backend } = await setup({ local: progressed(4000, 1), auth: fakeAuth('anon', { uid: 'u2', switched: true }) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u2', doc)
    const out = await linkAccount('google', deps)
    expect(out.resolution.kind).toBe('ask')
    expect(backend.docs.get('u2')).toBe(doc)
  })

  it('disarms an armed uid when the switched account cannot be fetched', async () => {
    vi.useFakeTimers()
    const base = createMemoryBackend()
    const slowU2: MemBackend = { ...base, fetch: (uid) => (uid === 'u2' ? new Promise(() => {}) : base.fetch(uid)) }
    const { deps, sync } = await setup({ local: progressed(4000), backend: slowU2, auth: fakeAuth('anon', { uid: 'u2', switched: true }) })
    await deps.auth.signInAnon()
    await reconcile(deps)
    expect(sync.uid).toBe('anon')
    base.docs.clear()
    const p = linkAccount('google', deps)
    await vi.advanceTimersByTimeAsync(CLOUD_FETCH_TIMEOUT_MS)
    expect((await p).resolution.kind).toBe('keep')
    expect(sync.uid).toBeNull()
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(base.docs.size).toBe(0)
  })

  it('an unswitched link after a timed-out reconcile reads the cloud before pushing', async () => {
    vi.useFakeTimers()
    const base = createMemoryBackend()
    let hang = true
    const flaky: MemBackend = { ...base, fetch: (uid) => (hang ? new Promise(() => {}) : base.fetch(uid)) }
    const { deps, sync } = await setup({ local: progressed(4000, 1), backend: flaky, auth: fakeAuth('anon', { uid: 'anon', switched: false }) })
    const first = reconcile(deps)
    await vi.advanceTimersByTimeAsync(CLOUD_FETCH_TIMEOUT_MS)
    await first
    hang = false
    const doc = toDoc(progressed(9000, 2), 'other')
    base.docs.set('anon', doc)
    const out = await linkAccount('google', deps)
    expect(out.resolution.kind).toBe('ask')
    expect(base.docs.get('anon')).toBe(doc)
    expect(sync.paused).toBe(true)
  })

  it('an unswitched link after a cloudTooNew reconcile leaves the newer doc alone', async () => {
    const { deps, backend } = await setup({ local: progressed(4000), auth: fakeAuth('anon', { uid: 'anon', switched: false }) })
    const doc = { ...toDoc(progressed(9000, 2), 'other'), v: 999 }
    backend.docs.set('anon', doc)
    expect((await reconcile(deps)).cloudTooNew).toBe(true)
    const out = await linkAccount('google', deps)
    expect(out.cloudTooNew).toBe(true)
    expect(backend.docs.get('anon')).toBe(doc)
  })
})

describe('linkAccount errors', () => {
  it('throws when the link itself fails', async () => {
    const auth = fakeAuth('anon')
    auth.link = async () => Promise.reject(new Error('auth/network-request-failed'))
    const { deps } = await setup({ auth })
    await expect(linkAccount('google', deps)).rejects.toThrow('network')
  })

  it('treats a failing reconcile after a successful link as offline', async () => {
    const { backend, deps, controller } = await setup({ auth: fakeAuth('anon', { uid: 'u2', switched: true }) })
    backend.docs.set('u2', toDoc(progressed(5000, 2), 'other'))
    controller.replaceState = async () => Promise.reject(new Error('disk full'))
    const out = await linkAccount('google', deps)
    expect(out.resolution.kind).toBe('keep')
    expect(out.uid).toBe('u2')
    expect(deps.sync.uid).toBeNull()
  })
})

describe('choose', () => {
  it('local: uploads local and stores the old cloud blob as the backup', async () => {
    const { deps, backend, controller, store, sync } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const out = await reconcile(deps)
    expect(await choose('local', deps, out.cloudBlob!, out.uid)).toBe(true)
    expect(sync.paused).toBe(false)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
    expect(await store.get(REPLACED_KEY)).toBe(cloud)
  })

  it('cloud: adopts the cloud save, backs up local and uploads', async () => {
    const { deps, backend, controller, store } = await setup({ local: progressed(4000, 1) })
    const oldLocal = controller.serialized()
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const out = await reconcile(deps)
    expect(await choose('cloud', deps, out.cloudBlob!, out.uid)).toBe(true)
    expect(controller.state.lifetimeEarned.eq(D(9000))).toBe(true)
    expect(await store.get(REPLACED_KEY)).toBe(oldLocal)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
  })

  it('is a no-op after the account switched', async () => {
    const { deps, backend, controller, store, sync } = await setup({ local: progressed(4000, 1), auth: fakeAuth('u1', { uid: 'u2', switched: true }) })
    const cloud = progressed(9000, 2)
    const doc = toDoc(cloud, 'other')
    backend.docs.set('u1', doc)
    const out = await reconcile(deps)
    expect(out.uid).toBe('u1')
    const before = controller.serialized()
    const backup = await store.get(REPLACED_KEY)
    await deps.auth.link('google')
    expect(await choose('cloud', deps, out.cloudBlob!, out.uid)).toBe(false)
    expect(controller.serialized()).toBe(before)
    expect(await store.get(REPLACED_KEY)).toBe(backup)
    expect(backend.docs.get('u1')).toBe(doc)
    expect(sync.paused).toBe(true)
  })

  it('is a no-op when the sync was disarmed for another uid', async () => {
    const { deps, backend, controller, sync } = await setup({ local: progressed(4000, 1) })
    backend.docs.set('u1', toDoc(progressed(9000, 2), 'other'))
    const out = await reconcile(deps)
    sync.uid = null
    const before = controller.serialized()
    expect(await choose('local', deps, out.cloudBlob!, out.uid)).toBe(false)
    expect(controller.serialized()).toBe(before)
  })

  it('does not unpause or flush when a newer reconcile starts while it saves', async () => {
    const { deps, backend, sync } = await setup({ local: progressed(4000, 1) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', doc)
    const out = await reconcile(deps)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const backup = deps.controller.backupReplaced.bind(deps.controller)
    deps.controller.backupReplaced = async (raw) => {
      await gate
      return backup(raw)
    }
    const picking = choose('local', deps, out.cloudBlob!, out.uid)
    const again = reconcile(deps)
    release()
    expect(await picking).toBe(false)
    expect((await again).resolution.kind).toBe('ask')
    expect(sync.paused).toBe(true)
    expect(backend.docs.get('u1')).toBe(doc)
  })
})

describe('synced base', () => {
  const HOUR = 3_600_000
  const base = async (store: KeyValueStore) => JSON.parse((await store.get(CLOUD_BASE_KEY)) ?? 'null')

  /** One session on this device that ends with this device's save in the cloud. */
  async function session() {
    const first = await setup({ local: progressed(4000, 1) })
    expect((await reconcile(first.deps)).resolution.kind).toBe('useLocal')
    await first.sync.flush()
    return first
  }

  it('is written after a successful push, from the blob actually pushed', async () => {
    const { store, backend } = await session()
    expect(await base(store)).toEqual({ uid: 'u1', sum: checksum(backend.docs.get('u1')!.blob) })
  })

  it('is written when this device adopts the cloud save on reconcile', async () => {
    const cloud = progressed(5000)
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const { store, deps } = await setup({ backend })
    expect((await reconcile(deps)).resolution.kind).toBe('useCloud')
    expect(await base(store)).toEqual({ uid: 'u1', sum: checksum(cloud) })
  })

  it('is written when the player picks the cloud save', async () => {
    const { deps, backend, store, sync } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    // A push that never lands, so only the adoption can have written the base.
    backend.push = () => new Promise(() => {})
    const out = await reconcile(deps)
    expect(await choose('cloud', deps, out.cloudBlob!, out.uid)).toBe(true)
    expect(sync.paused).toBe(false)
    expect(await base(store)).toEqual({ uid: 'u1', sum: checksum(cloud) })
  })

  it('a relaunch on the same device does not ask and pushes the local save', async () => {
    const { store, backend } = await session()
    const later = await setup({ store, backend, now: NOW + HOUR })
    const pushedBefore = backend.docs.get('u1')!
    // Offline time changed the local save, so it no longer equals what this device pushed.
    expect(later.controller.serialized()).not.toBe(pushedBefore.blob)
    const out = await reconcile(later.deps)
    expect(out.resolution.kind).toBe('useLocal')
    await later.sync.flush()
    expect(later.sync.paused).toBe(false)
    expect(backend.docs.get('u1')?.blob).toBe(later.controller.serialized())
  })

  it('asks when another device pushed since this device last synced', async () => {
    const { store, backend } = await session()
    const other = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', other)
    const later = await setup({ store, backend, now: NOW + HOUR })
    expect((await reconcile(later.deps)).resolution.kind).toBe('ask')
    expect(backend.docs.get('u1')).toBe(other)
  })

  it('a base for another account does not count', async () => {
    const { store, backend } = await session()
    backend.docs.set('u2', backend.docs.get('u1')!)
    const later = await setup({ store, backend, now: NOW + HOUR, auth: fakeAuth('u2') })
    expect((await reconcile(later.deps)).resolution.kind).toBe('ask')
  })

  it('without a base the old rule applies: both progressed asks', async () => {
    const { deps, backend, controller } = await setup({ local: progressed(4000, 1) })
    backend.docs.set('u1', toDoc(progressed(9000, 2), 'other'))
    expect(await controller.readCloudBase()).toBeNull()
    expect((await reconcile(deps)).resolution.kind).toBe('ask')
  })
})

describe('synced base invalidation', () => {
  const base = async (store: KeyValueStore) => JSON.parse((await store.get(CLOUD_BASE_KEY)) ?? 'null')

  it('A1: a matching base does not push a fresh local save over the cloud', async () => {
    const cloud = progressed(5000, 2)
    const doc = toDoc(cloud, 'other')
    const backend = createMemoryBackend()
    backend.docs.set('u1', doc)
    const { deps, controller, store } = await setup({ local: progressed(4000, 1), backend })
    await controller.reset()
    // Even if the base survived (written after the reset), a fresh local save must not count as descending.
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: checksum(cloud) }))
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('useCloud')
    expect(controller.state.lifetimeEarned.eq(D(5000))).toBe(true)
    expect(backend.docs.get('u1')).toBe(doc)
  })

  it('B2: adopting the cloud save clears the old base even if recording the new one fails', async () => {
    const cloud = progressed(5000, 2)
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const { deps, controller, store } = await setup({ backend })
    // A stale base that matches the cloud: the dangerous case.
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: checksum(cloud) }))
    controller.writeCloudBase = async () => {}
    expect((await reconcile(deps)).resolution.kind).toBe('useCloud')
    expect(await base(store)).toBeNull()
  })

  it('B2: picking the cloud save clears the old base even if recording the new one fails', async () => {
    const { deps, backend, controller, store } = await setup({ local: progressed(4000, 1) })
    backend.docs.set('u1', toDoc(progressed(9000, 2), 'other'))
    backend.push = () => new Promise(() => {})
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: 'previous' }))
    const out = await reconcile(deps)
    expect(out.resolution.kind).toBe('ask')
    controller.writeCloudBase = async () => {}
    expect(await choose('cloud', deps, out.cloudBlob!, out.uid)).toBe(true)
    expect(await base(store)).toBeNull()
  })

  it('B3: picking local clears the base before the push', async () => {
    const { deps, backend, store } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    backend.push = () => new Promise(() => {})
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: 'previous' }))
    const out = await reconcile(deps)
    expect(await choose('local', deps, out.cloudBlob!, out.uid)).toBe(true)
    expect(await base(store)).toBeNull()
  })

  it('B3: after picking local the base is the pushed local blob, never the rejected cloud one', async () => {
    const { deps, backend, store, sync } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const out = await reconcile(deps)
    expect(await choose('local', deps, out.cloudBlob!, out.uid)).toBe(true)
    await sync.flush()
    await new Promise((r) => setTimeout(r, 0))
    const b = await base(store)
    expect(b).toEqual({ uid: 'u1', sum: checksum(backend.docs.get('u1')!.blob) })
    expect(b.sum).not.toBe(checksum(cloud))
  })
})

describe('uploads that never settle', () => {
  const hanging = (): MemBackend => {
    const base = createMemoryBackend()
    return { ...base, push: () => new Promise(() => {}) }
  }

  it('reconcile resolves on useLocal', async () => {
    const { deps } = await setup({ local: progressed(4000), backend: hanging() })
    expect((await reconcile(deps)).resolution.kind).toBe('useLocal')
  })

  it('choose resolves for either pick', async () => {
    for (const which of ['local', 'cloud'] as const) {
      const backend = hanging()
      backend.docs.set('u1', toDoc(progressed(9000, 2), 'other'))
      const { deps } = await setup({ local: progressed(4000, 1), backend })
      const out = await reconcile(deps)
      expect(await choose(which, deps, out.cloudBlob!, out.uid)).toBe(true)
    }
  })

  it('an unswitched link resolves', async () => {
    const { deps } = await setup({ local: progressed(4000), auth: fakeAuth('anon', { uid: 'anon', switched: false }) })
    await reconcile(deps)
    ;(deps.backend as MemBackend).push = () => new Promise(() => {})
    deps.sync = new CloudSync(deps.backend, () => deps.controller.serialized(), 'dev', () => NOW)
    deps.sync.uid = 'anon'
    expect((await linkAccount('google', deps)).resolution.kind).toBe('keep')
  })
})

describe('adopting the cloud save arms the sync only once it is in place', () => {
  it('reconcile: a flush while the cloud save is being applied pushes nothing', async () => {
    const { deps, backend, controller, sync } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(5000, 2)
    const doc = toDoc(cloud, 'other')
    backend.docs.set('u1', doc)
    // Make the local save fresh so the cloud save is adopted without asking.
    await controller.reset()
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const replace = controller.replaceState.bind(controller)
    controller.replaceState = async (raw) => {
      await gate
      return replace(raw)
    }
    const p = reconcile(deps)
    await new Promise((r) => setTimeout(r, 0))
    expect(sync.uid).toBeNull()
    expect(await sync.flush()).toBe(false)
    expect(backend.docs.get('u1')).toBe(doc)
    release()
    expect((await p).resolution.kind).toBe('useCloud')
    expect(sync.uid).toBe('u1')
    expect(sync.paused).toBe(false)
  })

  it('reconcile stays disarmed when the cloud save cannot be applied', async () => {
    const { deps, backend, controller, sync } = await setup()
    backend.docs.set('u1', toDoc(progressed(5000, 2), 'other'))
    controller.replaceState = async () => false
    await expect(reconcile(deps)).rejects.toThrow()
    expect(sync.uid).toBeNull()
  })

  it('choose cloud: stays paused while the cloud save is being applied', async () => {
    const { deps, backend, controller, sync } = await setup({ local: progressed(4000, 1) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', doc)
    const out = await reconcile(deps)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const replace = controller.replaceState.bind(controller)
    controller.replaceState = async (raw) => {
      await gate
      return replace(raw)
    }
    const p = choose('cloud', deps, out.cloudBlob!, out.uid)
    await new Promise((r) => setTimeout(r, 0))
    expect(sync.paused).toBe(true)
    expect(await sync.flush()).toBe(false)
    expect(backend.docs.get('u1')).toBe(doc)
    release()
    expect(await p).toBe(true)
    expect(sync.paused).toBe(false)
  })
})

describe('fresh local, fresh cloud, matching base', () => {
  it('resolves useLocal without a picker (new player relaunching in the tutorial)', async () => {
    const { deps, backend, controller, store } = await setup()
    const cloud = serialize(createInitialState(NOW, 9))
    backend.docs.set('u1', toDoc(cloud, 'other'))
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: checksum(cloud) }))
    expect((await reconcile(deps)).resolution.kind).toBe('useLocal')
    await deps.sync.flush()
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
  })
})

describe('resetGame is account-wide', () => {
  const HOUR = 3_600_000
  const base = async (store: KeyValueStore) => JSON.parse((await store.get(CLOUD_BASE_KEY)) ?? 'null')

  it('while armed: backs up the old save, pushes the fresh game and records its base', async () => {
    const { deps, backend, controller, store, sync } = await setup({ local: progressed(4000, 1) })
    expect((await reconcile(deps)).resolution.kind).toBe('useLocal')
    await sync.flush()
    const old = controller.serialized()
    expect(backend.docs.get('u1')?.blob).toBe(old)
    await resetGame(deps)
    await sync.flush()
    await new Promise((r) => setTimeout(r, 0))
    expect(await store.get(REPLACED_KEY)).toBe(old)
    expect(controller.state.lifetimeEarned.lt(100)).toBe(true)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
    expect(await base(store)).toEqual({ uid: 'u1', sum: checksum(controller.serialized()) })

    // A relaunch does not bring the old progress back.
    const later = await setup({ store, backend, now: NOW + HOUR })
    expect((await reconcile(later.deps)).resolution.kind).not.toBe('useCloud')
    expect(later.controller.state.lifetimeEarned.lt(100)).toBe(true)
    await later.sync.flush()
    expect(JSON.parse(backend.docs.get('u1')!.blob).data.lifetimeEarned).not.toBe('4000')
  })

  it('while disarmed: stays local, pushes nothing and clears the base', async () => {
    const { deps, backend, controller, store, sync } = await setup({ local: progressed(4000, 1) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', doc)
    await store.set(CLOUD_BASE_KEY, JSON.stringify({ uid: 'u1', sum: checksum(doc.blob) }))
    const old = controller.serialized()
    expect(sync.uid).toBeNull()
    await resetGame(deps)
    await sync.flush()
    expect(backend.docs.get('u1')).toBe(doc)
    expect(await base(store)).toBeNull()
    expect(await store.get(REPLACED_KEY)).toBe(old)
  })

  it('while the picker is open: pushes nothing', async () => {
    const { deps, backend, sync } = await setup({ local: progressed(4000, 1) })
    const doc = toDoc(progressed(9000, 2), 'other')
    backend.docs.set('u1', doc)
    expect((await reconcile(deps)).resolution.kind).toBe('ask')
    await resetGame(deps)
    await sync.flush()
    expect(backend.docs.get('u1')).toBe(doc)
  })
})

describe('reconcile and an in-flight push for the same account', () => {
  function gatedBackend() {
    const mem = createMemoryBackend()
    const log: string[] = []
    let gate: Promise<void> | null = null
    let release: () => void = () => {}
    const backend: MemBackend = {
      docs: mem.docs,
      remove: mem.remove,
      fetch: async (uid) => {
        log.push('fetch')
        return mem.fetch(uid)
      },
      push: async (uid, doc) => {
        if (gate) await gate
        await mem.push(uid, doc)
        log.push('push')
      },
    }
    const hold = () => {
      gate = new Promise<void>((r) => (release = r))
    }
    return { backend, log, hold, release: () => release() }
  }

  it('waits for the in-flight push before reading the cloud', async () => {
    const g = gatedBackend()
    const { deps, controller, sync } = await setup({ local: progressed(4000, 1), backend: g.backend })
    await reconcile(deps)
    await sync.flush()
    g.hold()
    controller.dispatch((s) => (s.lifetimeEarned = D(4500)))
    const pushing = sync.flush()
    g.log.length = 0
    const again = reconcile(deps)
    await new Promise((r) => setTimeout(r, 0))
    g.release()
    await pushing
    await again
    expect(g.log.slice(0, 2)).toEqual(['push', 'fetch'])
  })

  it('a push that lands after a same-uid re-arm records no base', async () => {
    vi.useFakeTimers()
    const g = gatedBackend()
    const { deps, controller, sync, store } = await setup({ local: progressed(4000, 1), backend: g.backend })
    await reconcile(deps)
    await sync.flush()
    g.hold()
    controller.dispatch((s) => (s.lifetimeEarned = D(4500)))
    const pushing = sync.flush()
    // Another device uploads meanwhile.
    g.backend.docs.set('u1', toDoc(progressed(9000, 2), 'other'))
    const again = reconcile(deps)
    await vi.advanceTimersByTimeAsync(CLOUD_FETCH_TIMEOUT_MS)
    expect((await again).resolution.kind).toBe('ask')
    expect(sync.uid).toBe('u1')
    const before = await store.get(CLOUD_BASE_KEY)
    g.release()
    await pushing
    expect(await store.get(CLOUD_BASE_KEY)).toBe(before)
    expect(await store.get(CLOUD_BASE_KEY)).not.toBe(JSON.stringify({ uid: 'u1', sum: checksum(g.backend.docs.get('u1')!.blob) }))
  })
})

describe('deleteAccount', () => {
  const linked = () => {
    const auth = fakeAuth('u1')
    return auth
  }

  it('re-authenticates, removes the cloud save, deletes the user, erases local, then starts a fresh guest', async () => {
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(progressed(5000), 'dev'))
    const auth = linked()
    const calls: string[] = []
    auth.reauthenticate = async () => void calls.push('reauth')
    const del = auth.deleteUser
    auth.deleteUser = async () => {
      calls.push('delete')
      await del()
    }
    const { controller, store, deps } = await setup({ local: progressed(5000), backend, auth })
    await deleteAccount(deps)
    expect(calls).toEqual(['reauth', 'delete'])
    expect(backend.docs.has('u1')).toBe(false)
    expect(controller.state.lifetimeEarned.toNumber()).toBe(0)
    expect(await store.get(REPLACED_KEY)).toBe('')
    // Nothing still claims to descend from the deleted account's cloud save.
    expect((await controller.readCloudBase())?.uid).not.toBe('u1')
    expect(auth.current()?.uid).toBe('anon')
  })

  it('removes the cloud save before deleting the user, so the rules still allow it', async () => {
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(progressed(5000), 'dev'))
    const auth = linked()
    let docAtDelete: boolean | null = null
    auth.deleteUser = async () => {
      docAtDelete = backend.docs.has('u1')
    }
    const { deps } = await setup({ local: progressed(5000), backend, auth })
    await deleteAccount(deps)
    expect(docAtDelete).toBe(false)
  })

  it('changes nothing when re-authentication fails', async () => {
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(progressed(5000), 'dev'))
    const auth = linked()
    auth.reauthenticate = async () => {
      throw new Error('popup-closed-by-user')
    }
    const { controller, deps } = await setup({ local: progressed(5000), backend, auth })
    await expect(deleteAccount(deps)).rejects.toThrow()
    expect(backend.docs.has('u1')).toBe(true)
    expect(controller.state.lifetimeEarned.toNumber()).toBe(5000)
    expect(auth.current()?.uid).toBe('u1')
  })

  it('keeps the local save and the user when removing the cloud save fails', async () => {
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(progressed(5000), 'dev'))
    backend.remove = async () => {
      throw new Error('offline')
    }
    const auth = linked()
    const { controller, deps } = await setup({ local: progressed(5000), backend, auth })
    await expect(deleteAccount(deps)).rejects.toThrow()
    expect(controller.state.lifetimeEarned.toNumber()).toBe(5000)
    expect(auth.current()?.uid).toBe('u1')
  })

  it('keeps the local save when deleting the user fails', async () => {
    const backend = createMemoryBackend()
    const auth = linked()
    auth.deleteUser = async () => {
      throw new Error('auth/network-request-failed')
    }
    const { controller, deps } = await setup({ local: progressed(5000), backend, auth })
    await expect(deleteAccount(deps)).rejects.toThrow()
    expect(controller.state.lifetimeEarned.toNumber()).toBe(5000)
  })

  it('refuses a guest account and changes nothing', async () => {
    const auth = linked()
    auth.current = () => ({ uid: 'anon', anonymous: true, provider: null, email: null })
    const { controller, deps } = await setup({ local: progressed(5000), auth })
    await expect(deleteAccount(deps)).rejects.toThrow()
    expect(controller.state.lifetimeEarned.toNumber()).toBe(5000)
  })

  it('a reconcile already running cannot re-arm the sync and recreate the cloud save', async () => {
    const backend = createMemoryBackend()
    backend.docs.set('u1', toDoc(progressed(5000), 'dev'))
    const auth = linked()
    // The boot reconcile's read is slow: it settles only after the cloud save was removed.
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const fetch = backend.fetch.bind(backend)
    backend.fetch = async (uid) => {
      const doc = await fetch(uid)
      await gate
      return doc
    }
    const { controller, deps, sync } = await setup({ local: progressed(6000), backend, auth })
    // This device last pushed the cloud save, so the read resolves to 'useLocal' and would push.
    await controller.writeCloudBase('u1', backend.docs.get('u1')!.blob)
    const boot = reconcile(deps)
    const del = auth.deleteUser
    auth.deleteUser = async () => {
      // Between the removal and the user's deletion the account is still signed in.
      release()
      await boot
      await sync.settled()
      await del()
    }
    await deleteAccount(deps)
    expect(backend.docs.has('u1')).toBe(false)
  })

  it('stops pushes before removing the cloud save, so no upload can recreate it', async () => {
    const backend = createMemoryBackend()
    const { deps, sync } = await setup({ local: progressed(5000), backend, auth: linked() })
    sync.uid = 'u1'
    await deleteAccount(deps)
    // The old account is never pushed to again, even when the 120 s timer fires.
    sync.markDirty()
    sync.tick(CLOUD_PUSH_SEC + 1)
    await sync.settled()
    expect(backend.docs.has('u1')).toBe(false)
  })
})
