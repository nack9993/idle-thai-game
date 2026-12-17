import { describe, expect, it } from 'vitest'
import { parseLang } from '../../src/ui/i18n'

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
