import { describe, expect, it } from 'vitest'
import { CHECK, COIN, DISH, ICON, LANDMARK, LOCK, MOON, PAL, type Sprite, STAR, SUN, spriteRuns } from '../../src/art/pixels'

const all: [string, Sprite][] = [
  ...Object.entries(DISH),
  ...Object.entries(ICON),
  ...Object.entries(LANDMARK),
  ['coin', COIN],
  ['star', STAR],
  ['sun', SUN],
  ['moon', MOON],
  ['check', CHECK],
  ['lock', LOCK],
]

describe('sprites', () => {
  it.each(all)('%s is rectangular and uses only palette keys', (_, s) => {
    for (const row of s.rows) {
      expect(row.length).toBe(s.w)
      for (const ch of row) expect(ch === '.' || ch in PAL, `char ${ch}`).toBe(true)
    }
  })

  it('collapses rows into runs that cover every opaque pixel once', () => {
    const runs = spriteRuns(COIN)
    const opaque = COIN.rows.join('').replaceAll('.', '').length
    expect(runs.reduce((n, r) => n + r.len, 0)).toBe(opaque)
  })
})
