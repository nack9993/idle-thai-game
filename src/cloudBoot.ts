import { choose, deleteAccount, linkAccount, reconcile, resetGame, type SyncDeps, type SyncOutcome } from './app/accountFlow'
import { CloudSync, type CloudBackend } from './app/cloudSync'
import type { GameController } from './app/controller'
import type { AuthPort } from './platform/firebase'
import { account, bump, cloudActions, cloudTooNew, isNewGame, lastSync, nameDialog, onPrestige, savePick, storyOpen } from './ui/store'

/** How often to retry reading the cloud save while it could not be read. */
const RETRY_SEC = 120

/** What main calls from its ticker and visibility handler. */
export interface CloudHooks {
  tick(dtSec: number): void
  hidden(): void
  visible(): void
  /** True while the cloud save is unread and a retry is due. */
  needsRetry(): boolean
  /** Settles once no boot or retry reconcile is running. */
  idle(): Promise<void>
}

export interface CloudOptions {
  /** Called after another save replaced the running game, e.g. to end the tutorial. */
  onAdopted?: () => void
}

function isCancel(e: unknown): boolean {
  const err = e as { code?: unknown; message?: unknown } | null
  const text = `${String(err?.code ?? '')} ${String(err?.message ?? '')}`.toLowerCase()
  return text.includes('cancel') || text.includes('popup-closed')
}

/**
 * Wires the cloud save into the running game. Returns at once; the network work runs in the
 * background, and every failure leaves the player on the local save.
 */
export function startCloud(fb: { auth: AuthPort; backend: CloudBackend }, controller: GameController, opts: CloudOptions = {}): CloudHooks {
  const { auth, backend } = fb
  const device = typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 60)
  const sync = new CloudSync(backend, () => controller.serialized(), device, Date.now, (uid, blob) => void controller.writeCloudBase(uid, blob))
  const deps: SyncDeps = { auth, backend, controller, sync }

  /** The running game was swapped for another save: it is no longer a new game, so end the new-game flow. */
  const adopted = () => {
    isNewGame.value = false
    if (storyOpen.value === 'new') storyOpen.value = null
    if (nameDialog.value === 'start') nameDialog.value = null
    opts.onAdopted?.()
    bump()
  }

  const apply = (out: SyncOutcome) => {
    if (out.cloudTooNew) cloudTooNew.value = true
    else if (sync.uid !== null) cloudTooNew.value = false
    const r = out.resolution
    if (r.kind === 'useCloud') adopted()
    if (r.kind === 'ask' && out.cloudBlob !== null && out.uid !== null && auth.current()?.uid === out.uid) {
      savePick.value = { ...r, cloudBlob: out.cloudBlob, uid: out.uid }
    }
  }

  const reconcileNow = async () => {
    savePick.value = null
    apply(await reconcile(deps))
  }

  // Only one boot or retry reconcile at a time.
  let running: Promise<void> | null = null
  const connect = (): Promise<void> => {
    running ??= (async () => {
      try {
        if (!(await auth.ready())) await auth.signInAnon()
        account.value = auth.current()
        await reconcileNow()
      } catch {
        // Offline or auth unavailable: keep playing on the local save.
      } finally {
        running = null
      }
    })()
    return running
  }
  const needsRetry = () => sync.uid === null && !cloudTooNew.value && running === null

  let lastUid: string | null = null
  auth.onChange((a) => {
    account.value = a
    const uid = a?.uid ?? null
    if (savePick.value && savePick.value.uid !== uid) savePick.value = null
    if (uid !== lastUid) cloudTooNew.value = false
    lastUid = uid
  })

  onPrestige.value = () => {
    sync.markDirty()
    void sync.flush()
  }

  cloudActions.value = {
    link: async (p) => {
      savePick.value = null
      try {
        apply(await linkAccount(p, deps))
        return 'done'
      } catch (e) {
        return isCancel(e) ? 'done' : 'failed'
      } finally {
        // Linking keeps the uid, so onChange does not fire for it.
        account.value = auth.current()
      }
    },
    signOut: async () => {
      try {
        await auth.signOut()
      } catch {
        // Offline: signed out but no anonymous user yet; the retry signs in once the network is back.
      }
      account.value = auth.current()
      try {
        // Always reconcile: with no user this disarms the sync for the signed-out account.
        await reconcileNow()
      } catch {
        // Left to the retry.
      }
    },
    pick: async (which) => {
      const p = savePick.value
      if (!p) return
      let applied: boolean
      try {
        applied = await choose(which, deps, p.cloudBlob, p.uid)
      } catch {
        // Saving failed: leave the picker open so the player can try again.
        return
      }
      if (applied && which === 'cloud') adopted()
      if (savePick.value === p) savePick.value = null
    },
    reset: () => resetGame(deps),
    deleteAccount: async () => {
      savePick.value = null
      try {
        await deleteAccount(deps)
        cloudTooNew.value = false
        return 'done'
      } catch (e) {
        return isCancel(e) ? 'cancelled' : 'failed'
      } finally {
        account.value = auth.current()
      }
    },
  }

  void connect()

  let retryAcc = 0
  return {
    tick(dtSec) {
      sync.tick(dtSec)
      if (sync.lastSyncedAt !== lastSync.value) lastSync.value = sync.lastSyncedAt
      if (!needsRetry()) {
        retryAcc = 0
        return
      }
      retryAcc += dtSec
      if (retryAcc >= RETRY_SEC) {
        retryAcc = 0
        void connect()
      }
    },
    hidden() {
      void sync.flush()
    },
    visible() {
      if (needsRetry()) void connect()
    },
    needsRetry,
    idle: () => running ?? Promise.resolve(),
  }
}
