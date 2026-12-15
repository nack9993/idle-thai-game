import type { AuthPort, Provider } from '../platform/firebase'
import type { GameController } from './controller'
import type { CloudBackend, CloudDoc, CloudSync } from './cloudSync'
import { CURRENT_SAVE_VERSION, checksum } from '../core/save'
import { isFresh, resolve, type Resolution } from './saveSync'

export const CLOUD_FETCH_TIMEOUT_MS = 5000

export type SyncDeps = { auth: AuthPort; backend: CloudBackend; controller: GameController; sync: CloudSync }
/** `uid` is the account the outcome is about; pass it back to `choose`. */
export type SyncOutcome = { resolution: Resolution; cloudBlob: string | null; uid: string | null; cloudTooNew?: true }

const keep = (uid: string | null): SyncOutcome => ({ resolution: { kind: 'keep' }, cloudBlob: null, uid })

/** Bumped by every reconcile; a call whose fetch settles after a newer call started is stale. */
let gen = 0

/** Makes every reconcile still running stale, so none of them arms the sync or adopts a save. */
export function invalidateReconciles(): void {
  ++gen
}

/** Settles like `p`, or rejects after CLOUD_FETCH_TIMEOUT_MS. */
export async function withTimeout<T>(p: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('cloud timeout')), CLOUD_FETCH_TIMEOUT_MS)
  })
  try {
    return await Promise.race([p, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Fetches the cloud doc; rejects on backend error or after CLOUD_FETCH_TIMEOUT_MS. */
const fetchWithTimeout = (backend: CloudBackend, uid: string): Promise<CloudDoc | null> => withTimeout(backend.fetch(uid))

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
  // Let an upload already in flight land first, so the read below sees it. Bounded: an offline
  // upload may never settle, and the epoch bump above keeps it from recording a base anyway.
  const uploading = sync.settled()
  if (uploading) {
    try {
      await withTimeout(uploading)
    } catch {
      // Timed out: read anyway.
    }
  }

  let doc: CloudDoc | null
  try {
    doc = await fetchWithTimeout(backend, uid)
  } catch {
    return keep(uid)
  }
  const stale = () => mine !== gen || deps.auth.current()?.uid !== uid
  // A newer reconcile started, or the account changed, while we were fetching: the newer call owns the sync.
  if (stale()) return keep(uid)
  if (doc && doc.v > CURRENT_SAVE_VERSION) {
    // Written by a newer app version; an older client must never overwrite it.
    return { ...keep(uid), cloudTooNew: true }
  }
  const cloudRaw = doc?.blob ?? null
  const base = doc ? await controller.readCloudBase() : null
  if (stale()) return keep(uid)
  // The cloud still holds what this device last pushed or adopted, so the local save descends from it.
  // A fresh local save (reset, or a corrupt save replaced) never does: resolve() then adopts the cloud.
  const descends =
    doc !== null && base !== null && base.uid === uid && checksum(doc.blob) === base.sum && !isFresh(controller.state)
  const resolution: Resolution = descends ? { kind: 'useLocal' } : resolve(controller.serialized(), cloudRaw)
  switch (resolution.kind) {
    case 'useLocal':
    case 'keep':
      sync.uid = uid
      sync.paused = false
      // Not awaited: an offline upload may never settle, and CloudSync retries and coalesces on its own.
      if (resolution.kind === 'useLocal') void sync.flush()
      break
    case 'useCloud':
      // Stay disarmed until the cloud save is in place, so no push can carry the old local save.
      if (!(await controller.replaceState(cloudRaw as string))) throw new Error('cloud save could not be applied')
      await controller.writeCloudBase(uid, cloudRaw as string)
      // A newer reconcile that started meanwhile owns the sync; do not arm over it.
      if (stale()) break
      sync.uid = uid
      sync.paused = false
      break
    case 'ask':
      // Nothing is pushed until the player picks; pause so the 120 s timer cannot overwrite the cloud.
      sync.uid = uid
      sync.paused = true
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
  // The sync stays paused until the picked save is in place.
  if (which === 'cloud') {
    if (!(await controller.replaceState(cloudBlob))) throw new Error('cloud save could not be applied')
  } else {
    await controller.backupReplaced(cloudBlob)
    // The local save does not descend from the rejected cloud save; the next push records a new base.
    await controller.clearCloudBase()
  }
  // A reconcile that started while we saved owns the sync now; leave its pause alone.
  if (!current()) return false
  if (which === 'cloud') await controller.writeCloudBase(uid as string, cloudBlob)
  if (!current()) return false
  sync.paused = false
  // Not awaited: the picker must close even when the upload cannot settle offline.
  void sync.flush()
  return true
}

/**
 * Erases progress account-wide: the old save is kept under REPLACED_KEY, and when the sync is armed
 * for the signed-in account (cloud read this session, no picker open) the fresh game is pushed at once,
 * recording its base. Otherwise the reset stays local, the base is cleared, and the next reconcile decides.
 */
export async function resetGame(deps: SyncDeps): Promise<void> {
  const { auth, controller, sync } = deps
  const uid = sync.uid
  const armed = () => uid !== null && sync.uid === uid && !sync.paused && auth.current()?.uid === uid
  const wasArmed = armed()
  await controller.reset()
  if (!wasArmed || !armed()) return
  // Re-arm: a push of the erased save still in flight then records no base.
  sync.uid = uid
  sync.markDirty()
  // Not awaited: an offline upload may never settle; CloudSync retries on its own.
  void sync.flush()
}

/** Rejects only when linking itself fails; a failure after the link is treated as offline. */
export async function linkAccount(p: Provider, deps: SyncDeps): Promise<SyncOutcome> {
  const { account, switched } = await deps.auth.link(p)
  try {
    if (!switched) {
      // Push only if an earlier reconcile already read this account's cloud save; otherwise read first.
      if (deps.sync.uid !== account.uid) return await reconcile(deps)
      void deps.sync.flush()
      return keep(account.uid)
    }
    return await reconcile(deps)
  } catch {
    return keep(account.uid)
  }
}

/**
 * Deletes the signed-in, linked account and all its progress. Order matters: re-authenticate first
 * (deleting a user needs a recent sign-in), stop uploads, remove the cloud save while the rules still
 * allow it, delete the user, and only then erase this device's save. Rejects, with the local save
 * untouched, if any step up to deleting the user fails. Ends signed in as a fresh guest when online.
 */
export async function deleteAccount(deps: SyncDeps): Promise<void> {
  const { auth, backend, controller, sync } = deps
  const a = auth.current()
  if (!a || a.anonymous) throw new Error('no linked account to delete')
  await auth.reauthenticate()
  // A reconcile still running must not arm the sync (and push to saves/{uid}) between the removal
  // and the user's deletion; the caller also keeps new reconciles from starting meanwhile.
  invalidateReconciles()
  // Bump the arm epoch: no push may reach this account again, and one in flight records no base.
  sync.uid = null
  const uploading = sync.settled()
  if (uploading) await withTimeout(uploading).catch(() => undefined)
  await withTimeout(backend.remove(a.uid))
  await auth.deleteUser()
  await controller.eraseAll()
  try {
    await auth.signInAnon()
    await reconcile(deps)
  } catch {
    // Offline: the boot retry signs in and reconciles once the network is back.
  }
}
