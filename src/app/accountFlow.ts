import type { AuthPort, Provider } from '../platform/firebase'
import type { GameController } from './controller'
import type { CloudBackend, CloudDoc, CloudSync } from './cloudSync'
import { resolve, type Resolution } from './saveSync'

export const CLOUD_FETCH_TIMEOUT_MS = 5000

export type SyncDeps = { auth: AuthPort; backend: CloudBackend; controller: GameController; sync: CloudSync }
export type SyncOutcome = { resolution: Resolution; cloudBlob: string | null }

const KEEP: SyncOutcome = { resolution: { kind: 'keep' }, cloudBlob: null }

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
  const uid = deps.auth.current()?.uid
  if (!uid) return KEEP
  const { backend, controller, sync } = deps
  sync.uid = uid

  let doc: CloudDoc | null
  try {
    doc = await fetchWithTimeout(backend, uid)
  } catch {
    return KEEP
  }
  const cloudRaw = doc?.blob ?? null
  const resolution = resolve(controller.serialized(), cloudRaw)
  switch (resolution.kind) {
    case 'useLocal':
      await sync.flush()
      break
    case 'useCloud':
      await controller.replaceState(cloudRaw as string)
      break
    case 'ask':
      // Nothing is pushed until the player picks; pause so the 120 s timer cannot overwrite the cloud.
      sync.paused = true
      break
    case 'keep':
      break
  }
  return { resolution, cloudBlob: cloudRaw }
}

/** Applies the player's pick from the 'ask' dialog. */
export async function choose(which: 'local' | 'cloud', deps: SyncDeps, cloudBlob: string): Promise<void> {
  const { controller, sync } = deps
  if (which === 'cloud') await controller.replaceState(cloudBlob)
  else await controller.backupReplaced(cloudBlob)
  sync.paused = false
  await sync.flush()
}

export async function linkAccount(p: Provider, deps: SyncDeps): Promise<SyncOutcome> {
  const { account, switched } = await deps.auth.link(p)
  if (!switched) {
    deps.sync.uid = account.uid
    await deps.sync.flush()
    return KEEP
  }
  return reconcile(deps)
}
