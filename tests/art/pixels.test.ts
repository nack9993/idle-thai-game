import { describe, expect, it } from 'vitest'
import { CAT, CAT_BLINK, CHECK, COIN, DISH, ICON, LANDMARK, LOCK, MOON, PAL, type Sprite, STAR, SUN, spriteRuns } from '../../src/art/pixels'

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
  ['cat', CAT],
  ['cat blink', CAT_BLINK],
]

describe('sprites', () => {
  it('has the store icons', () => {
    expect(Object.keys(ICON)).toEqual(expect.arrayContaining(['gift', 'crown', 'clock']))
  })

  it.each(all)('%s is rectangular and uses only palette keys', (_, s) => {
    for (const row of s.rows) {
      expect(row.length).toBe(s.w)
      for (const ch of row) expect(ch === '.' || ch in (s.pal ?? {}) || ch in PAL, `char ${ch}`).toBe(true)
    }
  })

  it('collapses rows into runs that cover every opaque pixel once', () => {
    const runs = spriteRuns(COIN)
    const opaque = COIN.rows.join('').replaceAll('.', '').length
    expect(runs.reduce((n, r) => n + r.len, 0)).toBe(opaque)
  })

  it('draws both cat frames the same size, so the blink does not shift it', () => {
    expect([CAT_BLINK.w, CAT_BLINK.h]).toEqual([CAT.w, CAT.h])
  })
})
