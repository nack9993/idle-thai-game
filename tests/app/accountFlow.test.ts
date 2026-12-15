import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLOUD_FETCH_TIMEOUT_MS, choose, linkAccount, reconcile, type SyncDeps } from '../../src/app/accountFlow'
import { CLOUD_PUSH_SEC, CloudSync, createMemoryBackend, toDoc, type CloudBackend, type CloudDoc } from '../../src/app/cloudSync'
import { GameController, REPLACED_KEY } from '../../src/app/controller'
import { D } from '../../src/core/decimal'
import { CURRENT_SAVE_VERSION, serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import type { Account, AuthPort, Provider } from '../../src/platform/firebase'
import { createMemoryStore } from '../../src/platform/storage'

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
  }
}

function progressed(earned: number, seed = 1) {
  const s = createInitialState(NOW, seed)
  s.stars = 3
  s.locationIndex = 1
  s.lifetimeEarned = D(earned)
  return serialize(s)
}

async function setup(opts: { local?: string; backend?: MemBackend; auth?: AuthPort } = {}) {
  const store = createMemoryStore()
  const controller = new GameController(store, () => NOW)
  await controller.load()
  if (opts.local) await controller.replaceState(opts.local)
  const backend = opts.backend ?? createMemoryBackend()
  const sync = new CloudSync(backend, () => controller.serialized(), 'dev', () => NOW)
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
