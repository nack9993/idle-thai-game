import { Capacitor } from '@capacitor/core'
import { getApps, initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  OAuthProvider,
  connectAuthEmulator,
  deleteUser as fbDeleteUser,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  revokeAccessToken,
  signInAnonymously,
  signInWithCredential,
  signOut as fbSignOut,
  type Auth,
  type AuthCredential,
  type User,
} from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import type { CloudBackend } from '../app/cloudSync'
import { createFirestoreBackend } from './firestoreBackend'

export type Provider = 'apple' | 'google'

export interface Account {
  uid: string
  anonymous: boolean
  provider: Provider | null
  email: string | null
}

export interface AuthPort {
  current(): Account | null
  /** Resolves once persisted auth state has been restored. Call at boot. */
  ready(): Promise<Account | null>
  onChange(cb: (a: Account | null) => void): () => void
  signInAnon(): Promise<Account>
  link(p: Provider): Promise<{ account: Account; switched: boolean }>
  signOut(): Promise<Account>
  /** Signs the current linked user in again with their provider; account deletion needs a recent sign-in. */
  reauthenticate(): Promise<void>
  /** Deletes the current Firebase user (after `reauthenticate`), revoking Apple tokens when it can. */
  deleteUser(): Promise<void>
}

type Env = Record<string, string | boolean | undefined>

function toAccount(user: User): Account {
  const id = user.providerData[0]?.providerId
  const provider: Provider | null = id === 'apple.com' ? 'apple' : id === 'google.com' ? 'google' : null
  return { uid: user.uid, anonymous: user.isAnonymous, provider, email: user.email }
}

function errorCode(e: unknown): string | undefined {
  return (e as { code?: string } | null)?.code
}

/** Revoking the Apple token is best effort and must never hold up the account's deletion. */
export const REVOKE_TIMEOUT_MS = 4000

function revokeWithin(p: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('revoke timeout')), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

export function createAuthPort(auth: Auth): AuthPort {
  const needUser = (): User => {
    if (!auth.currentUser) throw new Error('no current user')
    return auth.currentUser
  }

  const signInAnon = async (): Promise<Account> => {
    // currentUser is null until persistence has restored; never replace a restored linked user.
    await auth.authStateReady()
    if (auth.currentUser) return toAccount(auth.currentUser)
    const cred = await signInAnonymously(auth)
    return toAccount(cred.user)
  }

  /** An Apple token from the last re-authentication, revoked when the user is deleted (Apple requires it). */
  let appleToken: string | null = null

  /** Native flow: the plugin returns provider tokens, which we turn into a Firebase credential. */
  async function nativeCredential(p: Provider): Promise<AuthCredential> {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
    if (p === 'apple') {
      const r = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true })
      const idToken = r.credential?.idToken
      if (!idToken) throw new Error('No idToken from apple sign-in')
      // Only a real Apple access token can go to revokeAccessToken. The plugin usually gives just an
      // authorizationCode, which that endpoint rejects; then revocation is skipped. Follow-up: native
      // revocation needs Auth.revokeToken(withAuthorizationCode:) through a bridge, or a server route.
      appleToken = r.credential?.accessToken ?? null
      return new OAuthProvider('apple.com').credential({ idToken, rawNonce: r.credential?.nonce ?? undefined })
    }
    const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
    const idToken = r.credential?.idToken
    if (!idToken) throw new Error('No idToken from google sign-in')
    return GoogleAuthProvider.credential(idToken)
  }

  function webProvider(p: Provider): OAuthProvider | GoogleAuthProvider {
    if (p === 'apple') {
      const apple = new OAuthProvider('apple.com')
      apple.addScope('email')
      return apple
    }
    return new GoogleAuthProvider()
  }

  function credentialFromError(p: Provider, e: unknown): AuthCredential | null {
    const err = e as never
    return p === 'apple' ? OAuthProvider.credentialFromError(err) : GoogleAuthProvider.credentialFromError(err)
  }

  const link: AuthPort['link'] = async (p) => {
    const user = needUser()
    let cred: AuthCredential | null = null
    try {
      if (Capacitor.isNativePlatform()) {
        cred = await nativeCredential(p)
        const res = await linkWithCredential(user, cred)
        return { account: toAccount(res.user), switched: false }
      }
      const res = await linkWithPopup(user, webProvider(p))
      return { account: toAccount(res.user), switched: false }
    } catch (e) {
      if (errorCode(e) !== 'auth/credential-already-in-use') throw e
      // The identity already belongs to another account: sign in to it instead. Prefer the
      // credential from the error: an Apple credential is single-use, so `cred` may be spent.
      const existing = credentialFromError(p, e) ?? cred
      if (!existing) throw e
      try {
        const res = await signInWithCredential(auth, existing)
        return { account: toAccount(res.user), switched: true }
      } catch (again) {
        // The failed link spent the Apple token, and the server's reply may lack what is needed to
        // reuse it. Only a new one from Apple works then, so the player confirms a second time.
        if (p !== 'apple' || !Capacitor.isNativePlatform() || errorCode(again) === 'auth/network-request-failed') throw again
        console.warn('[auth] sign-in with the spent Apple credential failed:', errorCode(again))
        const res = await signInWithCredential(auth, await nativeCredential('apple'))
        return { account: toAccount(res.user), switched: true }
      }
    }
  }

  return {
    ready: async () => {
      await auth.authStateReady()
      return auth.currentUser ? toAccount(auth.currentUser) : null
    },
    current: () => (auth.currentUser ? toAccount(auth.currentUser) : null),
    onChange: (cb) => onAuthStateChanged(auth, (u) => cb(u ? toAccount(u) : null)),
    signInAnon,
    link,
    signOut: async () => {
      await fbSignOut(auth)
      return signInAnon()
    },
    reauthenticate: async () => {
      const user = needUser()
      const p = toAccount(user).provider
      if (!p) throw new Error('no provider to re-authenticate with')
      appleToken = null
      if (Capacitor.isNativePlatform()) {
        await reauthenticateWithCredential(user, await nativeCredential(p))
        if (p !== 'apple') appleToken = null
        return
      }
      const res = await reauthenticateWithPopup(user, webProvider(p))
      if (p === 'apple') appleToken = OAuthProvider.credentialFromResult(res)?.accessToken ?? null
    },
    deleteUser: async () => {
      const user = needUser()
      const token = appleToken
      appleToken = null
      if (token) {
        try {
          await revokeWithin(revokeAccessToken(auth, token), REVOKE_TIMEOUT_MS)
        } catch {
          // Best effort: the account is still deleted; the player can also revoke in Apple ID settings.
        }
      }
      await fbDeleteUser(user)
    },
  }
}

let cached: { auth: AuthPort; backend: CloudBackend } | null = null

/** Returns null (guest mode, no network) unless Firebase config is present in the env. */
export function initFirebase(env: Env = import.meta.env): { auth: AuthPort; backend: CloudBackend } | null {
  const apiKey = env.VITE_FIREBASE_API_KEY
  const projectId = env.VITE_FIREBASE_PROJECT_ID
  if (!apiKey || !projectId) return null
  if (cached) return cached
  const app = getApps()[0] ?? initializeApp({
    apiKey: String(apiKey),
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ? String(env.VITE_FIREBASE_AUTH_DOMAIN) : undefined,
    projectId: String(projectId),
    appId: env.VITE_FIREBASE_APP_ID ? String(env.VITE_FIREBASE_APP_ID) : undefined,
  })
  // The default getAuth() persistence can hang in the capacitor:// WKWebView, so pin IndexedDB there.
  const auth = Capacitor.isNativePlatform()
    ? initializeAuth(app, { persistence: indexedDBLocalPersistence })
    : getAuth(app)
  const db = getFirestore(app)
  if (env.VITE_FIREBASE_EMULATOR === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  cached = { auth: createAuthPort(auth), backend: createFirestoreBackend(db) }
  return cached
}
