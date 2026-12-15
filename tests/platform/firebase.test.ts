import { describe, expect, it } from 'vitest'
import { createAuthPort, initFirebase } from '../../src/platform/firebase'

describe('initFirebase', () => {
  it('returns null without config and does not throw', () => {
    expect(() => initFirebase({})).not.toThrow()
    expect(initFirebase({})).toBeNull()
  })
  it('returns null when only one of the required keys is set', () => {
    expect(initFirebase({ VITE_FIREBASE_API_KEY: 'k' })).toBeNull()
    expect(initFirebase({ VITE_FIREBASE_PROJECT_ID: 'p' })).toBeNull()
  })
})

describe('createAuthPort restore handling', () => {
  it('signInAnon waits for restore and keeps a restored linked user', async () => {
    const restored = { uid: 'u1', isAnonymous: false, email: 'a@b.c', providerData: [{ providerId: 'apple.com' }] }
    const fake: { currentUser: unknown; authStateReady: () => Promise<void> } = {
      currentUser: null,
      authStateReady: async () => {
        await Promise.resolve()
        fake.currentUser = restored
      },
    }
    const port = createAuthPort(fake as never)
    const acc = await port.signInAnon()
    expect(acc).toEqual({ uid: 'u1', anonymous: false, provider: 'apple', email: 'a@b.c' })
  })
  it('ready resolves with the restored account', async () => {
    const fake = { currentUser: null as unknown, authStateReady: async () => { fake.currentUser = { uid: 'u2', isAnonymous: true, email: null, providerData: [] } } }
    expect(await createAuthPort(fake as never).ready()).toEqual({ uid: 'u2', anonymous: true, provider: null, email: null })
  })
  it('ready resolves null when nobody is signed in', async () => {
    const fake = { currentUser: null, authStateReady: async () => {} }
    expect(await createAuthPort(fake as never).ready()).toBeNull()
  })
})

describe('createAuthPort account deletion', () => {
  it('reauthenticate and deleteUser reject when nobody is signed in', async () => {
    const port = createAuthPort({ currentUser: null, authStateReady: async () => {} } as never)
    await expect(port.reauthenticate()).rejects.toThrow()
    await expect(port.deleteUser()).rejects.toThrow()
  })
  it('reauthenticate rejects for a guest, who has no provider to sign in with', async () => {
    const guest = { uid: 'g', isAnonymous: true, email: null, providerData: [] }
    const port = createAuthPort({ currentUser: guest, authStateReady: async () => {} } as never)
    await expect(port.reauthenticate()).rejects.toThrow(/provider/)
  })
})
