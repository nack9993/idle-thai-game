import { describe, expect, it } from 'vitest'
import { LOCATIONS, MENUS } from '../../src/core/data'
import { en, nameOf, parseLang } from '../../src/ui/i18n'

describe('parseLang', () => {
  it('keeps the language the player picked, whatever the device speaks', () => {
    expect(parseLang('th', ['en-US'])).toBe('th')
    expect(parseLang('en', ['th-TH'])).toBe('en')
  })

  it('follows the device when nothing was picked', () => {
    expect(parseLang(null, ['th-TH', 'en-US'])).toBe('th')
    expect(parseLang(null, ['en-GB', 'th-TH'])).toBe('en')
    expect(parseLang(null, ['TH'])).toBe('th')
  })

  it('takes the first device language the game has', () => {
    expect(parseLang(null, ['de-DE', 'th-TH', 'en-US'])).toBe('th')
  })

  it('falls back to English when the device has no supported language', () => {
    expect(parseLang(null, ['de-DE', 'ja'])).toBe('en')
    expect(parseLang(null, [])).toBe('en')
  })

  it('matches the language itself, not just its first letters', () => {
    expect(parseLang(null, ['thx', 'de'])).toBe('en')
  })

  it('ignores a stored value it does not know', () => {
    expect(parseLang('fr', ['th-TH'])).toBe('th')
  })
})

describe('names in the language of the game', () => {
  const named = [...LOCATIONS, ...Object.values(MENUS).flatMap((menu) => Object.values(menu))]

  it('picks the name for the language', () => {
    expect(nameOf(LOCATIONS[0], 'th')).toBe('ซอยหน้าบ้าน')
    expect(nameOf(LOCATIONS[0], 'en')).toBe('Home Alley')
  })

  it('has no Thai letters in English', () => {
    for (const text of [...named.map((n) => nameOf(n, 'en')), ...Object.values(en)]) expect(text).not.toMatch(/[ก-๎]/)
  })
})
