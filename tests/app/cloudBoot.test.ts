import { afterEach, describe, expect, it } from 'vitest'
import { CLOUD_PUSH_SEC, createMemoryBackend, toDoc, type CloudBackend, type CloudDoc } from '../../src/app/cloudSync'
import { GameController } from '../../src/app/controller'
import { startCloud } from '../../src/cloudBoot'
import { D } from '../../src/core/decimal'
import { serialize } from '../../src/core/save'
import { createInitialState } from '../../src/core/state'
import type { Account, AuthPort } from '../../src/platform/firebase'
import { createMemoryStore } from '../../src/platform/storage'
import { account, cloudActions, isNewGame, nameDialog, onPrestige, savePick, storyOpen } from '../../src/ui/store'

const NOW = 1_000_000

/** A Firebase-like auth that fails every network call while `net.online` is false. */
function fakeAuth(net: { online: boolean }, start: Account | null) {
  let cur = start
  let anonCount = 0
  const offline = () => Promise.reject(Object.assign(new Error('offline'), { code: 'auth/network-request-failed' }))
  const signInAnon = async (): Promise<Account> => {
    if (cur) return cur
    if (!net.online) return offline()
    cur = { uid: `anon${++anonCount}`, anonymous: true, provider: null, email: null }
    return cur
  }
  const auth: AuthPort = {
    current: () => cur,
    ready: async () => cur,
    onChange: () => () => {},
    signInAnon,
    link: async () => offline(),
    signOut: async () => {
      cur = null
      return signInAnon()
    },
    reauthenticate: async () => {},
    deleteUser: async () => {
      cur = null
    },
  }
  return auth
}

function offlineBackend(net: { online: boolean }): CloudBackend & { docs: Map<string, CloudDoc> } {
  const base = createMemoryBackend()
  return {
    docs: base.docs,
    fetch: (uid) => (net.online ? base.fetch(uid) : Promise.reject(new Error('offline'))),
    push: (uid, doc) => (net.online ? base.push(uid, doc) : Promise.reject(new Error('offline'))),
    remove: (uid) => (net.online ? base.remove(uid) : Promise.reject(new Error('offline'))),
  }
}

function progressed(earned: number, seed = 1) {
  const s = createInitialState(NOW, seed)
  s.stars = 3
  s.locationIndex = 1
  s.lifetimeEarned = D(earned)
  return serialize(s)
}

async function setup(net: { online: boolean }, start: Account | null) {
  const controller = new GameController(createMemoryStore(), () => NOW)
  await controller.load()
  const auth = fakeAuth(net, start)
  const backend = offlineBackend(net)
  let adopted = 0
  const hooks = startCloud({ auth, backend }, controller, { onAdopted: () => adopted++ })
  await hooks.idle()
  return { controller, auth, backend, hooks, adoptedCount: () => adopted }
}

afterEach(() => {
  account.value = null
  savePick.value = null
  cloudActions.value = null
  onPrestige.value = null
  storyOpen.value = null
  nameDialog.value = null
  isNewGame.value = false
})

const linked: Account = { uid: 'u1', anonymous: false, provider: 'google', email: 'a@b.c' }

describe('startCloud sign-out', () => {
  it('offline: disarms the sync for the signed-out account and keeps the retry on', async () => {
    const net = { online: true }
    const { hooks, backend, controller } = await setup(net, linked)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
    expect(hooks.needsRetry()).toBe(false)
    net.online = false
    await cloudActions.value!.signOut()
    expect(account.value).toBeNull()
    expect(hooks.needsRetry()).toBe(true)
    // Nothing more is pushed to the signed-out account.
    net.online = true
    const before = backend.docs.get('u1')
    hooks.tick(CLOUD_PUSH_SEC - 1)
    expect(backend.docs.get('u1')).toBe(before)
  })

  it('a later retry, once online, signs in anonymously and reconnects', async () => {
    const net = { online: true }
    const { hooks, backend, controller } = await setup(net, linked)
    net.online = false
    await cloudActions.value!.signOut()
    net.online = true
    hooks.visible()
    await hooks.idle()
    expect(account.value?.uid).toBe('anon1')
    expect(hooks.needsRetry()).toBe(false)
    expect(backend.docs.get('anon1')?.blob).toBe(controller.serialized())
  })

  it('the 120 s timer also retries', async () => {
    const net = { online: false }
    const { hooks, backend } = await setup(net, null)
    expect(hooks.needsRetry()).toBe(true)
    net.online = true
    hooks.tick(60)
    await hooks.idle()
    expect(account.value).toBeNull()
    hooks.tick(60)
    await hooks.idle()
    expect(account.value?.uid).toBe('anon1')
    expect(backend.docs.has('anon1')).toBe(true)
  })
})

describe('startCloud adopting a cloud save', () => {
  it('ends the new-game flow and the tutorial', async () => {
    const net = { online: true }
    const controller = new GameController(createMemoryStore(), () => NOW)
    await controller.load()
    const backend = offlineBackend(net)
    backend.docs.set('u1', toDoc(progressed(5000), 'other'))
    isNewGame.value = true
    storyOpen.value = 'new'
    nameDialog.value = 'start'
    let adopted = 0
    const hooks = startCloud({ auth: fakeAuth(net, linked), backend }, controller, { onAdopted: () => adopted++ })
    await hooks.idle()
    expect(controller.state.lifetimeEarned.eq(D(5000))).toBe(true)
    expect(isNewGame.value).toBe(false)
    expect(storyOpen.value).toBeNull()
    expect(nameDialog.value).toBeNull()
    expect(adopted).toBe(1)
  })

  it('leaves a replayed story and a rename alone', async () => {
    const net = { online: true }
    const controller = new GameController(createMemoryStore(), () => NOW)
    await controller.load()
    const backend = offlineBackend(net)
    backend.docs.set('u1', toDoc(progressed(5000), 'other'))
    storyOpen.value = 'replay'
    nameDialog.value = 'rename'
    const hooks = startCloud({ auth: fakeAuth(net, linked), backend }, controller)
    await hooks.idle()
    expect(storyOpen.value).toBe('replay')
    expect(nameDialog.value).toBe('rename')
  })
})

describe('startCloud link', () => {
  it('reports a failed link', async () => {
    await setup({ online: true }, { ...linked, anonymous: true, provider: null })
    expect(await cloudActions.value!.link('google')).toBe('failed')
  })

  it('does not report a cancelled link', async () => {
    const { auth } = await setup({ online: true }, { ...linked, anonymous: true, provider: null })
    auth.link = async () => Promise.reject(Object.assign(new Error('x'), { code: 'auth/popup-closed-by-user' }))
    expect(await cloudActions.value!.link('google')).toBe('done')
  })

  it('does not report a failure when only the reconcile after the link fails', async () => {
    const { auth, backend, controller, hooks } = await setup({ online: true }, { ...linked, anonymous: true, provider: null })
    backend.docs.set('u1', toDoc(progressed(5000), 'other'))
    controller.replaceState = async () => Promise.reject(new Error('disk full'))
    auth.link = async () => ({ account: linked, switched: true })
    expect(await cloudActions.value!.link('google')).toBe('done')
    expect(hooks.needsRetry()).toBe(true)
  })
})

describe('startCloud reset', () => {
  it('erases the cloud save too while the sync is armed', async () => {
    const net = { online: true }
    const { hooks, backend, controller } = await setup(net, linked)
    controller.dispatch((s) => {
      s.stars = 3
      s.lifetimeEarned = D(5000)
    })
    hooks.hidden()
    await new Promise((r) => setTimeout(r, 0))
    expect(JSON.parse(backend.docs.get('u1')!.blob).data.lifetimeEarned).toBe('5000')
    await cloudActions.value!.reset()
    await new Promise((r) => setTimeout(r, 0))
    expect(controller.state.stars).toBe(0)
    expect(backend.docs.get('u1')?.blob).toBe(controller.serialized())
  })
})

describe('startCloud account deletion', () => {
  it('starts no reconcile while deleting, so nothing recreates the removed cloud save', async () => {
    const net = { online: true }
    const { hooks, auth, backend } = await setup(net, linked)
    expect(backend.docs.has('u1')).toBe(true)
    let release!: () => void
    const gate = new Promise<void>((r) => (release = r))
    const del = auth.deleteUser
    auth.deleteUser = async () => {
      await gate
      await del()
    }
    const done = cloudActions.value!.deleteAccount()
    // A second request (a double tap on Retry) joins the first.
    expect(cloudActions.value!.deleteAccount()).toBe(done)
    await new Promise((r) => setTimeout(r, 0))
    expect(backend.docs.has('u1')).toBe(false)
    // The sync is disarmed for u1, but no retry or visibility reconcile may run until the deletion ends.
    expect(hooks.needsRetry()).toBe(false)
    hooks.visible()
    hooks.tick(121)
    await hooks.idle()
    await new Promise((r) => setTimeout(r, 0))
    expect(backend.docs.has('u1')).toBe(false)
    release()
    expect(await done).toBe('done')
    expect(backend.docs.has('u1')).toBe(false)
  })

  it('reads the cloud save again after a cancelled re-sign-in', async () => {
    const net = { online: true }
    const { hooks, auth } = await setup(net, linked)
    auth.reauthenticate = async () => {
      throw Object.assign(new Error('cancelled'), { code: 'auth/popup-closed-by-user' })
    }
    expect(await cloudActions.value!.deleteAccount()).toBe('cancelled')
    await hooks.idle()
    expect(hooks.needsRetry()).toBe(false)
  })
})
