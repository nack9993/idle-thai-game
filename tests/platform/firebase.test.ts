import { describe, expect, it } from 'vitest'
import { initFirebase } from '../../src/platform/firebase'

describe('initFirebase', () => {
  it('returns null without config and does not throw', () => {
    expect(() => initFirebase({})).not.toThrow()
    expect(initFirebase({})).toBeNull()
  })
  it('returns null when only one of the required keys is set', () => {
    expect(initFirebase({ VITE_FIREBASE_API_KEY: 'k' })).toBeNull()
    expect(initFirebase({ VITE_FIREBASE_PROJECT_ID: 'p' })).toBeNull()
  })
})
