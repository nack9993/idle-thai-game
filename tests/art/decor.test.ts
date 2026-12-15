import { describe, expect, it } from 'vitest'
import { DECOR } from '../../src/art/decor'
import { PAL } from '../../src/art/pixels'

describe('decor sprites', () => {
  it.each(Object.entries(DECOR))('%s is rectangular and uses only palette keys', (_, s) => {
    expect(s.rows).toHaveLength(s.h)
    for (const row of s.rows) {
      expect(row.length).toBe(s.w)
      for (const ch of row) expect(ch === '.' || ch in PAL || (s.pal !== undefined && ch in s.pal), `char ${ch}`).toBe(true)
    }
  })
})
