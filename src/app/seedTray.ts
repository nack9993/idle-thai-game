import type { PlantId } from '../core/types'

/**
 * The farm's seed tray: hidden until an empty plot is tapped, then open until a seed is picked for that
 * plot or something else is tapped. One pick sows one plot. Pure rules; the caller sows and stores the result.
 */
export interface SeedTray {
  /** The empty plot the seed goes into. */
  plot: number
  /** The locked seed just tapped, whose reason the tray shows. */
  look: PlantId | null
}

export interface SeedTap {
  tray: SeedTray | null
  sow: { plot: number; seed: PlantId } | null
}

export function tapEmptyPlot(plot: number): SeedTray {
  return { plot, look: null }
}

/** `open`: whether the seed can be grown now. */
export function tapSeed(tray: SeedTray, seed: PlantId, open: boolean): SeedTap {
  if (!open) return { tray: { ...tray, look: seed }, sow: null }
  return { tray: null, sow: { plot: tray.plot, seed } }
}
