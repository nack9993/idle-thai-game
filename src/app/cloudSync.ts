export const CLOUD_PUSH_SEC = 120

export interface CloudDoc {
  blob: string
  v: number
  lifetimeEarned: string
  savedAt: number
  device: string
}

export interface CloudBackend {
  fetch(uid: string): Promise<CloudDoc | null>
  push(uid: string, doc: CloudDoc): Promise<void>
  /** Deletes the account's cloud save; resolves when there was none. */
  remove(uid: string): Promise<void>
}

export function createMemoryBackend(): CloudBackend & { docs: Map<string, CloudDoc> } {
  const docs = new Map<string, CloudDoc>()
  return {
    docs,
    fetch: async (uid) => docs.get(uid) ?? null,
    push: async (uid, doc) => {
      docs.set(uid, doc)
    },
    remove: async (uid) => {
      docs.delete(uid)
    },
  }
}

/** Builds the cloud document from a raw save string produced by our own serializer. */
export function toDoc(raw: string, device: string): CloudDoc {
  const parsed = JSON.parse(raw) as { v: number; data: { lifetimeEarned: string; lastSavedAt: number } }
  return { blob: raw, v: parsed.v, lifetimeEarned: parsed.data.lifetimeEarned, savedAt: parsed.data.lastSavedAt, device }
}

export class CloudSync {
  private armedUid: string | null = null
  /** Bumped on every arm or disarm, so a push can tell it still belongs to the session that started it. */
  private epoch = 0
  /** The account uploads go to; null while disarmed. Every assignment starts a new arm epoch. */
  get uid(): string | null {
    return this.armedUid
  }
  set uid(v: string | null) {
    this.armedUid = v
    this.epoch++
  }
  lastSyncedAt: number | null = null
  pending = false
  /** While true, flush() pushes nothing (the save picker is open and must not lose the cloud save). */
  paused = false
  private acc = 0
  private inFlight: Promise<boolean> | null = null
  private followUp: Promise<boolean> | null = null

  constructor(
    private backend: CloudBackend,
    private getRaw: () => string,
    private device: string,
    private now: () => number,
    /** Called after a push lands, with the uid and blob actually pushed. */
    private onPushed?: (uid: string, blob: string) => void,
  ) {}

  tick(dtSec: number): void {
    if (this.uid === null) {
      this.acc = Math.min(this.acc + dtSec, CLOUD_PUSH_SEC)
      return
    }
    this.acc += dtSec
    if (this.acc >= CLOUD_PUSH_SEC) {
      this.acc = 0
      void this.flush()
    }
  }

  markDirty(): void {
    this.pending = true
  }

  flush(): Promise<boolean> {
    if (this.uid === null || this.paused) return Promise.resolve(false)
    // A pending follow-up must win over inFlight: between a push settling and the
    // follow-up starting there is a microtask gap in which inFlight is already null.
    if (this.followUp) return this.followUp
    if (this.inFlight) {
      // Merge every flush made during a push into one follow-up push of the newest save.
      this.followUp = this.inFlight.then(() => {
        this.followUp = null
        return this.run()
      })
      return this.followUp
    }
    return this.run()
  }

  /** Settles once the push in flight or queued is done (never rejects); null when there is none. */
  settled(): Promise<void> | null {
    const p = this.followUp ?? this.inFlight
    return p ? p.then(() => undefined, () => undefined) : null
  }

  private run(): Promise<boolean> {
    const p = this.push().finally(() => {
      if (this.inFlight === p) this.inFlight = null
    })
    this.inFlight = p
    return p
  }

  private async push(): Promise<boolean> {
    const uid = this.uid
    const epoch = this.epoch
    if (uid === null || this.paused) return false
    try {
      const doc = toDoc(this.getRaw(), this.device)
      await this.backend.push(uid, doc)
      // The sync was re-armed (account switch, or a newer reconcile even for the same uid) or paused
      // during the upload: the push landed, but recording it could mark a base that claims false descent.
      if (this.epoch === epoch && !this.paused) {
        this.onPushed?.(uid, doc.blob)
        this.lastSyncedAt = this.now()
        this.pending = false
      }
      return true
    } catch {
      this.pending = true
      return false
    }
  }
}
