import { describe, expect, it } from 'vitest'
import { trackFor } from '../../src/app/musicTrack'
import { LOCATIONS } from '../../src/core/data'
import { PHRASES } from '../../src/platform/music'

const base = { story: false, home: false, farm: false, locationId: 'soi' }

describe('trackFor', () => {
  it('leaves the music to a playing story', () => {
    expect(trackFor({ ...base, story: true, home: true })).toBeUndefined()
  })

  it('plays the title tune on Home, then the farm or the location', () => {
    expect(trackFor({ ...base, home: true, farm: true })).toBe('home')
    expect(trackFor({ ...base, farm: true, locationId: 'hang' })).toBe('farm')
    expect(trackFor({ ...base, locationId: 'yaowarat' })).toBe('yaowarat')
  })

  it('has a tune for every location', () => {
    for (const loc of LOCATIONS) {
      const track = trackFor({ ...base, locationId: loc.id })!
      expect(track, loc.id).toBe(loc.id)
      expect(PHRASES[track], loc.id).toBeDefined()
    }
  })
})
