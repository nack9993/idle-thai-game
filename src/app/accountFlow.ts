import type { AuthPort, Provider } from '../platform/firebase'
import type { GameController } from './controller'
import type { CloudBackend, CloudDoc, CloudSync } from './cloudSync'
import { CURRENT_SAVE_VERSION } from '../core/save'
import { resolve, type Resolution } from './saveSync'

export const CLOUD_FETCH_TIMEOUT_MS = 5000

export type SyncDeps = { auth: AuthPort; backend: CloudBackend; controller: GameController; sync: CloudSync }
/** `uid` is the account the outcome is about; pass it back to `choose`. */
export type SyncOutcome = { resolution: Resolution; cloudBlob: string | null; uid: string | null; cloudTooNew?: true }

const keep = (uid: string | null): SyncOutcome => ({ resolution: { kind: 'keep' }, cloudBlob: null, uid })

/** Bumped by every reconcile; a call whose fetch settles after a newer call started is stale. */
let gen = 0

/** Fetches the cloud doc; rejects on backend error or after CLOUD_FETCH_TIMEOUT_MS. */
async function fetchWithTimeout(backend: CloudBackend, uid: string): Promise<CloudDoc | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('cloud fetch timeout')), CLOUD_FETCH_TIMEOUT_MS)
  })
  try {
    return await Promise.race([backend.fetch(uid), timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Reconciles the local save with the signed-in account's cloud save. Booting awaits auth before calling this. */
export async function reconcile(deps: SyncDeps): Promise<SyncOutcome> {
  const mine = ++gen
  const uid = deps.auth.current()?.uid ?? null
  const { backend, controller, sync } = deps
  if (!uid) {
    sync.uid = null
    return keep(null)
  }
  // Disarmed until the cloud save has been read: a push before that could overwrite it unseen.
  sync.uid = null

  let doc: CloudDoc | null
  try {
    doc = await fetchWithTimeout(backend, uid)
  } catch {
    return keep(uid)
  }
  // A newer reconcile started, or the account changed, while we were fetching: the newer call owns the sync.
  if (mine !== gen || deps.auth.current()?.uid !== uid) return keep(uid)
  if (doc && doc.v > CURRENT_SAVE_VERSION) {
    // Written by a newer app version; an older client must never overwrite it.
    return { ...keep(uid), cloudTooNew: true }
  }
  sync.uid = uid
  sync.paused = false
  const cloudRaw = doc?.blob ?? null
  const resolution = resolve(controller.serialized(), cloudRaw)
  switch (resolution.kind) {
    case 'useLocal':
      await sync.flush()
      break
    case 'useCloud':
      try {
        await controller.replaceState(cloudRaw as string)
      } catch (e) {
        // The cloud save could not be applied; disarm so the old local save cannot overwrite it.
        if (sync.uid === uid) sync.uid = null
        throw e
      }
      break
    case 'ask':
      // Nothing is pushed until the player picks; pause so the 120 s timer cannot overwrite the cloud.
      sync.paused = true
      break
    case 'keep':
      break
  }
  return { resolution, cloudBlob: cloudRaw, uid }
}

/**
 * Applies the player's pick from the 'ask' dialog for account `uid`. Does nothing and returns
 * false when the account or the armed sync has moved on since that dialog was opened.
 */
export async function choose(which: 'local' | 'cloud', deps: SyncDeps, cloudBlob: string, uid: string | null): Promise<boolean> {
  const { auth, controller, sync } = deps
  const mine = gen
  const current = () => uid !== null && mine === gen && sync.uid === uid && auth.current()?.uid === uid
  if (!current()) return false
  if (which === 'cloud') await controller.replaceState(cloudBlob)
  else await controller.backupReplaced(cloudBlob)
  // A reconcile that started while we saved owns the sync now; leave its pause alone.
  if (!current()) return false
  sync.paused = false
  await sync.flush()
  return true
}

/** Rejects only when linking itself fails; a failure after the link is treated as offline. */
export async function linkAccount(p: Provider, deps: SyncDeps): Promise<SyncOutcome> {
  const { account, switched } = await deps.auth.link(p)
  try {
    if (!switched) {
      // Push only if an earlier reconcile already read this account's cloud save; otherwise read first.
      if (deps.sync.uid !== account.uid) return await reconcile(deps)
      await deps.sync.flush()
      return keep(account.uid)
    }
    return await reconcile(deps)
  } catch {
    return keep(account.uid)
  }
}
