import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  signInWithApple: vi.fn(),
  signInWithGoogle: vi.fn(),
  linkWithCredential: vi.fn(),
  signInWithCredential: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'ios' } }))
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: { signInWithApple: m.signInWithApple, signInWithGoogle: m.signInWithGoogle },
}))
vi.mock('firebase/auth', async (original) => ({
  ...(await original<typeof import('firebase/auth')>()),
  linkWithCredential: m.linkWithCredential,
  signInWithCredential: m.signInWithCredential,
}))

const { createAuthPort } = await import('../../src/platform/firebase')

const guest = { uid: 'guest', isAnonymous: true, email: null, providerData: [] }
const old = { uid: 'old', isAnonymous: false, email: 'a@b.c', providerData: [{ providerId: 'apple.com' }] }
const port = () => createAuthPort({ currentUser: guest } as never)
const fail = (code: string, customData?: unknown) => Object.assign(new Error(code), { code, customData })
/** The server says the Apple ID belongs to another account; its reply carries no nonce. */
const inUse = () =>
  fail('auth/credential-already-in-use', { _tokenResponse: { providerId: 'apple.com', oauthIdToken: 'token-1' } })

describe('linking an identity that already has an account, on iOS', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let n = 0
    m.signInWithApple.mockImplementation(async () => ({ credential: { idToken: `token-${++n}`, nonce: `nonce-${n}` } }))
    m.linkWithCredential.mockRejectedValue(inUse())
  })

  it('asks Apple again when the spent credential is refused', async () => {
    m.signInWithCredential
      .mockRejectedValueOnce(fail('auth/missing-or-invalid-nonce'))
      .mockResolvedValueOnce({ user: old })
    const r = await port().link('apple')
    expect(r).toEqual({ account: { uid: 'old', anonymous: false, provider: 'apple', email: 'a@b.c' }, switched: true })
    expect(m.signInWithApple).toHaveBeenCalledTimes(2)
    expect(m.signInWithCredential.mock.calls[1][1].toJSON()).toMatchObject({ idToken: 'token-2', nonce: 'nonce-2' })
  })

  it('asks only once when the credential still works', async () => {
    m.signInWithCredential.mockResolvedValue({ user: old })
    expect((await port().link('apple')).switched).toBe(true)
    expect(m.signInWithApple).toHaveBeenCalledTimes(1)
  })

  it('does not ask again when the network failed', async () => {
    m.signInWithCredential.mockRejectedValue(fail('auth/network-request-failed'))
    await expect(port().link('apple')).rejects.toMatchObject({ code: 'auth/network-request-failed' })
    expect(m.signInWithApple).toHaveBeenCalledTimes(1)
  })

  it('reports other link errors without signing in', async () => {
    m.linkWithCredential.mockRejectedValue(fail('auth/operation-not-allowed'))
    await expect(port().link('apple')).rejects.toMatchObject({ code: 'auth/operation-not-allowed' })
    expect(m.signInWithCredential).not.toHaveBeenCalled()
  })
})
