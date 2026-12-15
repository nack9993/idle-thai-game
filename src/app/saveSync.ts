import type { Decimal } from '../core/decimal'
import { deserialize } from '../core/save'
import type { GameState } from '../core/types'

export type SaveSummary = {
  locationIndex: number
  stars: number
  cash: Decimal
  lifetimeEarned: Decimal
  savedAt: number
}

export type Resolution =
  | { kind: 'keep' }
  | { kind: 'useLocal' }
  | { kind: 'useCloud' }
  | { kind: 'ask'; local: SaveSummary; cloud: SaveSummary; recommend: 'local' | 'cloud' }

/** A save with no real progress yet (the tutorial flag lives in another key, so it is not checked). */
export function isFresh(s: GameState): boolean {
  return s.stars === 0 && s.locationIndex === 0 && s.lifetimeEarned.lt(100)
}

function toSummary(s: GameState): SaveSummary {
  return {
    locationIndex: s.locationIndex,
    stars: s.stars,
    cash: s.cash,
    lifetimeEarned: s.lifetimeEarned,
    savedAt: s.lastSavedAt,
  }
}

export function summarize(raw: string): SaveSummary | null {
  const s = deserialize(raw)
  return s ? toSummary(s) : null
}

/** Decide which of the local and cloud saves wins; pure, no I/O. */
export function resolve(localRaw: string | null, cloudRaw: string | null): Resolution {
  if (localRaw === cloudRaw) return { kind: 'keep' }
  const local = localRaw === null ? null : deserialize(localRaw)
  const cloud = cloudRaw === null ? null : deserialize(cloudRaw)
  if (!local && !cloud) return { kind: 'keep' }
  if (!cloud) return { kind: 'useLocal' }
  if (!local) return { kind: 'useCloud' }

  const localFresh = isFresh(local)
  const cloudFresh = isFresh(cloud)
  // Both fresh: the local one is in play and pushing it is harmless.
  if (localFresh && cloudFresh) return { kind: 'useLocal' }
  if (localFresh) return { kind: 'useCloud' }
  if (cloudFresh) return { kind: 'useLocal' }

  const l = toSummary(local)
  const c = toSummary(cloud)
  const recommend =
    l.lifetimeEarned.eq(c.lifetimeEarned) ? (c.savedAt > l.savedAt ? 'cloud' : 'local') : c.lifetimeEarned.gt(l.lifetimeEarned) ? 'cloud' : 'local'
  return { kind: 'ask', local: l, cloud: c, recommend }
}
