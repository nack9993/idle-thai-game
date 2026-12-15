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
    expect(out).toEqual({ resolution: { kind: 'keep' }, cloudBlob: null })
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

describe('linkAccount', () => {
  it('flushes and keeps when the uid did not change', async () => {
    const { deps, backend, controller } = await setup({ local: progressed(4000), auth: fakeAuth('anon', { uid: 'anon', switched: false }) })
    const out = await linkAccount('google', deps)
    expect(out).toEqual({ resolution: { kind: 'keep' }, cloudBlob: null })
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

  it('disarms the sync when the switched account cannot be fetched', async () => {
    vi.useFakeTimers()
    const base = createMemoryBackend()
    const hang: MemBackend = { ...base, fetch: () => new Promise(() => {}) }
    const { deps, sync } = await setup({ local: progressed(4000), backend: hang, auth: fakeAuth('anon', { uid: 'u2', switched: true }) })
    const p = linkAccount('google', deps)
    await vi.advanceTimersByTimeAsync(CLOUD_FETCH_TIMEOUT_MS)
    expect((await p).resolution.kind).toBe('keep')
    sync.tick(CLOUD_PUSH_SEC)
    await sync.flush()
    expect(base.docs.size).toBe(0)
  })
})

describe('choose', () => {
  it('local: uploads local and stores the old cloud blob as the backup', async () => {
    const { deps, backend, controller, store, sync } = await setup({ local: progressed(4000, 1) })
    const cloud = progressed(9000, 2)
    backend.docs.set('u1', toDoc(cloud, 'other'))
    const out = await reconcile(deps)
    await choose('local', deps, out.cloudBlob!)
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
    await choose('cloud', deps, out.cloudBlob!)
    expect(controller.state.lifetimeEarned.eq(D(9000))).toBe(true)
    expect(await store.get(REPLACED_KEY)).toBe(oldLocal)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
  })
})
