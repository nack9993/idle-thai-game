import { LOCATIONS } from '../../core/data'
import { type Frame, queueSlotArt } from '../layout'
import { hang } from './hang'
import type { LocationTheme, Stage } from './paint'
import { soi } from './soi'
import { taladNat } from './taladNat'
import { tuekThaew } from './tuekThaew'
import { yaowarat } from './yaowarat'

export type { GlowSpot, LocationTheme, Paint, Stage } from './paint'

/** One look per location, keyed by location id. */
export const THEMES: Record<string, LocationTheme> = { soi, 'talad-nat': taladNat, 'tuek-thaew': tuekThaew, yaowarat, hang }

/** The look of a location. Out-of-range indexes clamp, like dishFor. */
export function themeFor(locationIndex: number): LocationTheme {
  const loc = LOCATIONS[Math.min(Math.max(0, locationIndex), LOCATIONS.length - 1)]
  return THEMES[loc.id]
}

/** Where the backdrop's bands fall for a layout. */
export function stageOf(f: Frame): Stage {
  return {
    W: Math.ceil(f.artW),
    H: Math.ceil(f.artH),
    cartX: f.cartX,
    cartY: f.cartY,
    walkEnd: f.cartY + 4,
    row0: queueSlotArt(0, f).y,
    row1: queueSlotArt(5, f).y,
  }
}
