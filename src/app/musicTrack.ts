import type { MusicMood } from '../platform/music'

export interface MusicScene {
  /** A story is playing: it picks its own moods. */
  story: boolean
  /** The title screen is up. */
  home: boolean
  /** The farm tab is open. */
  farm: boolean
  /** Id of the location the shop stands in. */
  locationId: string
}

const LOCATION_TRACKS: ReadonlySet<string> = new Set(['soi', 'talad-nat', 'tuek-thaew', 'yaowarat', 'hang'])

/**
 * The background tune for what is on screen, or undefined while a story is playing
 * (the story chooses). Each location has its own tune; the farm has one of its own.
 */
export function trackFor(s: MusicScene): MusicMood | undefined {
  if (s.story) return undefined
  if (s.home) return 'home'
  if (s.farm) return 'farm'
  return LOCATION_TRACKS.has(s.locationId) ? (s.locationId as MusicMood) : 'soi'
}
