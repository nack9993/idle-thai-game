import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import * as street from '../../src/art/streetArt'

/** The sizes in streetArt.ts are copied from the importer's output: they must match the files. */
describe('street tiles', () => {
  const sets = Object.entries(street).filter(([k]) => k.endsWith('_STREET')) as [string, street.StreetSet][]
  it('covers every location', () => expect(sets.length).toBe(5))
  for (const [name, set] of sets) {
    it(`${name} sizes match the PNGs`, () => {
      for (const t of Object.values(set)) {
        const file = join('src/assets/street', t.url.split('/').pop()!.split('?')[0])
        const png = PNG.sync.read(readFileSync(file))
        expect([png.width, png.height], file).toEqual([t.w, t.h])
      }
    })
  }
})
