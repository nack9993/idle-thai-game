import { Capacitor } from '@capacitor/core'
import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  OAuthProvider,
  connectAuthEmulator,
  getAuth,
  linkWithCredential,
  linkWithPopup,
  onAuthStateChanged,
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
  onChange(cb: (a: Account | null) => void): () => void
  signInAnon(): Promise<Account>
  link(p: Provider): Promise<{ account: Account; switched: boolean }>
  signOut(): Promise<Account>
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

function createAuthPort(auth: Auth): AuthPort {
  const needUser = (): User => {
    if (!auth.currentUser) throw new Error('no current user')
    return auth.currentUser
  }

  const signInAnon = async (): Promise<Account> => {
    if (auth.currentUser) return toAccount(auth.currentUser)
    const cred = await signInAnonymously(auth)
    return toAccount(cred.user)
  }

  /** Native flow: the plugin returns provider tokens, which we turn into a Firebase credential. */
  async function nativeCredential(p: Provider): Promise<AuthCredential> {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
    if (p === 'apple') {
      const r = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true })
      return new OAuthProvider('apple.com').credential({
        idToken: r.credential?.idToken ?? undefined,
        rawNonce: r.credential?.nonce ?? undefined,
      })
    }
    const r = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
    return GoogleAuthProvider.credential(r.credential?.idToken ?? null)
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
      // The identity already belongs to another account: sign in to it instead.
      const existing = cred ?? credentialFromError(p, e)
      if (!existing) throw e
      const res = await signInWithCredential(auth, existing)
      return { account: toAccount(res.user), switched: true }
    }
  }

  return {
    current: () => (auth.currentUser ? toAccount(auth.currentUser) : null),
    onChange: (cb) => onAuthStateChanged(auth, (u) => cb(u ? toAccount(u) : null)),
    signInAnon,
    link,
    signOut: async () => {
      await fbSignOut(auth)
      return signInAnon()
    },
  }
}

/** Returns null (guest mode, no network) unless Firebase config is present in the env. */
export function initFirebase(env: Env = import.meta.env): { auth: AuthPort; backend: CloudBackend } | null {
  const apiKey = env.VITE_FIREBASE_API_KEY
  const projectId = env.VITE_FIREBASE_PROJECT_ID
  if (!apiKey || !projectId) return null
  const app = initializeApp({
    apiKey: String(apiKey),
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ? String(env.VITE_FIREBASE_AUTH_DOMAIN) : undefined,
    projectId: String(projectId),
    appId: env.VITE_FIREBASE_APP_ID ? String(env.VITE_FIREBASE_APP_ID) : undefined,
  })
  const auth = getAuth(app)
  const db = getFirestore(app)
  if (env.VITE_FIREBASE_EMULATOR === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  return { auth: createAuthPort(auth), backend: createFirestoreBackend(db) }
}
