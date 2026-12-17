import type { GameState, PlantId } from '../core/types'

/**
 * The farm's seed tray: hidden until an empty plot is tapped, then open until every plot is sown or
 * something else is tapped. Pure rules; the caller sows and stores the result.
 */
export interface SeedTray {
  /** The empty plot the next seed goes into; null once a seed is held. */
  plot: number | null
  /** The seed held: tapping an empty plot sows it. */
  seed: PlantId | null
  /** The seed the tray describes: the held one, or a locked one just tapped. */
  look: PlantId | null
}

export interface SeedTap {
  tray: SeedTray
  sow: { plot: number; seed: PlantId } | null
}

export function tapEmptyPlot(tray: SeedTray | null, plot: number): SeedTap {
  if (tray?.seed) return { tray: { ...tray, look: tray.seed }, sow: { plot, seed: tray.seed } }
  return { tray: { plot, seed: null, look: tray?.look ?? null }, sow: null }
}

/** `open`: whether the seed can be grown now. */
export function tapSeed(tray: SeedTray, seed: PlantId, open: boolean): SeedTap {
  if (!open) return { tray: { ...tray, look: seed }, sow: null }
  return { tray: { plot: null, seed, look: seed }, sow: tray.plot === null ? null : { plot: tray.plot, seed } }
}

/** The tray once a seed went in: closed when no empty plot is left. */
export function afterSow(s: GameState, tray: SeedTray): SeedTray | null {
  return s.farm.plots.some((p) => p.crop === null) ? tray : null
}
