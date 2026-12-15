import { describe, expect, it } from 'vitest'
import { DEFAULT_VN_PREFS, parseVnPrefs } from '../../src/app/vnPrefs'

describe('vnPrefs', () => {
  it('falls back to defaults for missing or broken values', () => {
    expect(parseVnPrefs(null)).toEqual(DEFAULT_VN_PREFS)
    expect(parseVnPrefs('{oops')).toEqual(DEFAULT_VN_PREFS)
    expect(parseVnPrefs('[1]')).toEqual(DEFAULT_VN_PREFS)
    expect(parseVnPrefs('{"textSpeed":"fast"}')).toEqual(DEFAULT_VN_PREFS)
  })

  it('keeps stored values and clamps them to range', () => {
    expect(parseVnPrefs('{"textSpeed":20,"autoDelaySec":3,"musicVol":0.4,"sfxVol":0}')).toEqual({
      textSpeed: 20,
      autoDelaySec: 3,
      musicVol: 0.4,
      sfxVol: 0,
    })
    const p = parseVnPrefs('{"textSpeed":999,"autoDelaySec":-1,"musicVol":2,"sfxVol":-3}')
    expect(p).toEqual({ textSpeed: 90, autoDelaySec: 0.6, musicVol: 1, sfxVol: 0 })
  })
})
