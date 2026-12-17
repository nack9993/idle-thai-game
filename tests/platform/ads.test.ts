import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AD_LOAD_TIMEOUT_MS, AD_MAX_AGE_MS, createAdMobAds } from '../../src/platform/ads'

type Listener = (x?: unknown) => void

/** A stand-in for the native plugin; events fire in the order iOS sends them. */
function setup(opts: { testAds?: boolean } = {}) {
  const listeners: Record<string, Listener[]> = {}
  const log: string[] = []
  const cfg = {
    consent: async () => ({ status: 'NOT_REQUIRED', canRequestAds: true, isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }),
    form: async () => ({ status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' }),
    tracking: 'notDetermined',
    back: async () => {},
    load: async () => ({ adUnitId: 'unit' }),
    show: async () => ({ type: 'x', amount: 1 }),
  }
  const AdMob = {
    requestConsentInfo: () => (log.push('consent'), cfg.consent()),
    showConsentForm: () => (log.push('form'), cfg.form()),
    showPrivacyOptionsForm: async () => void log.push('privacy'),
    trackingAuthorizationStatus: async () => ({ status: cfg.tracking }),
    requestTrackingAuthorization: async () => void log.push('att'),
    initialize: async () => void log.push('init'),
    prepareRewardVideoAd: () => (log.push('load'), cfg.load()),
    showRewardVideoAd: () => (log.push('show'), cfg.show()),
    addListener: async (name: string, fn: Listener) => {
      ;(listeners[name] ??= []).push(fn)
      return { remove: async () => void (listeners[name] = listeners[name].filter((f) => f !== fn)) }
    },
  }
  const ads = createAdMobAds({
    load: async () => ({ AdMob }) as never,
    adId: 'unit',
    testAds: opts.testAds ?? false,
    pauseAudio: () => void log.push('pause'),
    resumeAudio: () => void log.push('resume'),
    whenBack: () => cfg.back(),
  })
  const fire = (name: string) => [...(listeners[name] ?? [])].forEach((f) => f())
  const count = (x: string) => log.filter((l) => l === x).length
  return { ads, cfg, log, fire, count, listening: () => Object.values(listeners).flat().length }
}

const DISMISSED = 'onRewardedVideoAdDismissed'
const flush = () => vi.advanceTimersByTimeAsync(0)

describe('AdMob rewarded ads', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('asks for consent, then tracking, then starts the SDK and preloads', async () => {
    const t = setup()
    await t.ads.prepare()
    expect(t.log).toEqual(['consent', 'att', 'init', 'load'])
    await t.ads.prepare()
    expect(t.count('consent')).toBe(1)
    expect(t.count('load')).toBe(1)
  })

  it('does not ask about tracking again once answered', async () => {
    const t = setup()
    t.cfg.tracking = 'denied'
    await t.ads.prepare()
    expect(t.count('att')).toBe(0)
    expect(t.count('load')).toBe(1)
  })

  it('shows the consent form where it is required, and then offers the privacy options', async () => {
    const t = setup()
    t.cfg.consent = async () => ({ status: 'REQUIRED', canRequestAds: false, isConsentFormAvailable: true, privacyOptionsRequirementStatus: 'REQUIRED' })
    await t.ads.prepare()
    expect(t.count('form')).toBe(1)
    expect(t.count('load')).toBe(1)
    expect(t.ads.privacyOptionsRequired()).toBe(true)
    await t.ads.showPrivacyOptions()
    expect(t.count('privacy')).toBe(1)
  })

  it('never requests an ad without consent', async () => {
    const t = setup()
    t.cfg.consent = async () => ({ status: 'REQUIRED', canRequestAds: false, isConsentFormAvailable: false, privacyOptionsRequirementStatus: 'REQUIRED' })
    expect(await t.ads.show()).toBe('unavailable')
    expect(t.count('att')).toBe(0)
    expect(t.count('init')).toBe(0)
    expect(t.count('load')).toBe(0)
  })

  it('blocks real ads when the consent check fails, and checks again next time', async () => {
    const t = setup()
    const ok = t.cfg.consent
    t.cfg.consent = async () => Promise.reject(new Error('offline'))
    await t.ads.prepare()
    expect(t.count('load')).toBe(0)
    t.cfg.consent = ok
    await t.ads.prepare()
    expect(t.count('load')).toBe(1)
  })

  it('lets test ads through when the consent check fails', async () => {
    const t = setup({ testAds: true })
    t.cfg.consent = async () => Promise.reject(new Error('no form configured'))
    await t.ads.prepare()
    expect(t.count('load')).toBe(1)
  })

  it('pays only after the watched ad is closed, then loads the next one', async () => {
    const t = setup()
    await t.ads.prepare()
    let out: string | null = null
    void t.ads.show().then((r) => (out = r))
    await flush()
    expect(out).toBeNull()
    expect(t.count('resume')).toBe(0)
    t.fire(DISMISSED)
    await flush()
    expect(out).toBe('earned')
    expect(t.log.slice(-4)).toEqual(['pause', 'show', 'resume', 'load'])
    expect(t.listening()).toBe(0)
  })

  it('waits for the game to be back on screen before paying', async () => {
    const t = setup()
    await t.ads.prepare()
    let back!: () => void
    t.cfg.back = () => new Promise((r) => (back = r))
    let out: string | null = null
    void t.ads.show().then((r) => (out = r))
    await flush()
    t.fire(DISMISSED)
    await flush()
    expect(out).toBeNull()
    back()
    await flush()
    expect(out).toBe('earned')
  })

  it('reports an ad closed early as skipped', async () => {
    const t = setup()
    await t.ads.prepare()
    t.cfg.show = async () => Promise.reject(Object.assign(new Error('dismissed'), { code: 'REWARDED_AD_CANCELLED' }))
    expect(await t.ads.show()).toBe('skipped')
    expect(t.count('resume')).toBe(1)
    expect(t.listening()).toBe(0)
  })

  it('reports an ad that cannot be shown as unavailable', async () => {
    const t = setup()
    await t.ads.prepare()
    t.cfg.show = async () => Promise.reject(new Error('no root view'))
    expect(await t.ads.show()).toBe('unavailable')
    expect(t.count('resume')).toBe(1)
  })

  it('is unavailable without fill, and a later request loads again', async () => {
    const t = setup()
    const ok = t.cfg.load
    t.cfg.load = async () => Promise.reject(new Error('no fill'))
    expect(await t.ads.show()).toBe('unavailable')
    expect(t.count('show')).toBe(0)
    const tries = t.count('load')
    t.cfg.load = ok
    void t.ads.show()
    await flush()
    expect(t.count('load')).toBe(tries + 1)
    expect(t.count('show')).toBe(1)
  })

  it('gives up on a slow load but keeps the ad for the next request', async () => {
    const t = setup()
    let loaded!: (x: { adUnitId: string }) => void
    t.cfg.load = () => new Promise((r) => (loaded = r))
    const first = t.ads.show()
    await vi.advanceTimersByTimeAsync(AD_LOAD_TIMEOUT_MS)
    expect(await first).toBe('unavailable')
    loaded({ adUnitId: 'unit' })
    await flush()
    expect(t.count('show')).toBe(0)
    void t.ads.show()
    await flush()
    expect(t.count('load')).toBe(1)
    expect(t.count('show')).toBe(1)
  })

  it('replaces an ad that has gone stale', async () => {
    const t = setup()
    await t.ads.prepare()
    await vi.advanceTimersByTimeAsync(AD_MAX_AGE_MS + 1)
    void t.ads.show()
    await flush()
    expect(t.count('load')).toBe(2)
    expect(t.count('show')).toBe(1)
  })
})
