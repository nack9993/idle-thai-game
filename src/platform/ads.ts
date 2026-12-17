import type { AdOutcome } from '../app/rewardGate'

type AdMobModule = typeof import('@capacitor-community/admob')

export interface AdMobDeps {
  /** Loads the plugin. It must come wrapped in its module: the bare plugin proxy breaks promises. */
  load: () => Promise<Pick<AdMobModule, 'AdMob'>>
  adId: string
  /** The unit only serves Google's test ads, so a failed consent check need not block it. */
  testAds: boolean
  pauseAudio: () => void
  resumeAudio: () => void
  /**
   * Resolves once the page is visible again. iOS hides it behind an ad, and the game then counts
   * that time as a break, which would eat into a boost paid out too early.
   */
  whenBack: () => Promise<void>
}

/** How long a player waits for an ad before being told there is none. */
export const AD_LOAD_TIMEOUT_MS = 10_000
/** AdMob drops a loaded ad after an hour; replace it a little before that. */
export const AD_MAX_AGE_MS = 55 * 60_000

/** Plugin event names, spelled out so this file does not pull the plugin into the web build. */
const DISMISSED = 'onRewardedVideoAdDismissed' as never
const FAILED_TO_SHOW = 'onRewardedVideoAdFailedToShow' as never
/** The plugin's error code when the player closes the ad before earning the reward. */
const CLOSED_EARLY = 'REWARDED_AD_CANCELLED'

/**
 * Rewarded ads through AdMob. Nothing is requested until the player may be asked about consent
 * and tracking: call `prepare` at a calm moment, or let the first `show` do it.
 */
export function createAdMobAds(deps: AdMobDeps) {
  let privacyOptions = false
  let starting: Promise<boolean> | null = null
  let loading: Promise<boolean> | null = null
  let loadedAt: number | null = null

  async function askConsent(): Promise<boolean> {
    const { AdMob } = await deps.load()
    try {
      let info = await AdMob.requestConsentInfo()
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await AdMob.showConsentForm()
      privacyOptions = info.privacyOptionsRequirementStatus === 'REQUIRED'
      return info.canRequestAds
    } catch {
      return deps.testAds
    }
  }

  async function start(): Promise<boolean> {
    if (!(await askConsent())) return false
    const { AdMob } = await deps.load()
    // Denied or not, ads still serve; the answer only decides whether they are personalised.
    if ((await AdMob.trackingAuthorizationStatus()).status === 'notDetermined') await AdMob.requestTrackingAuthorization()
    await AdMob.initialize({ maxAdContentRating: 'ParentalGuidance' as never })
    return true
  }

  /** True once ads may be requested; a refusal or failure is checked again on the next call. */
  const ready = (): Promise<boolean> =>
    (starting ??= start()
      .catch(() => false)
      .then((ok) => {
        if (!ok) starting = null
        return ok
      }))

  const fresh = () => loadedAt !== null && Date.now() - loadedAt < AD_MAX_AGE_MS

  /** Has an ad in hand, loading one if needed; false without fill. Never rejects. */
  function fill(): Promise<boolean> {
    if (fresh()) return Promise.resolve(true)
    return (loading ??= deps
      .load()
      .then(({ AdMob }) => AdMob.prepareRewardVideoAd({ adId: deps.adId }))
      .then(
        () => {
          loadedAt = Date.now()
          return true
        },
        () => false,
      )
      .finally(() => (loading = null)))
  }

  function withTimeout(p: Promise<boolean>): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), AD_LOAD_TIMEOUT_MS)
      void p.then((ok) => {
        clearTimeout(timer)
        resolve(ok)
      })
    })
  }

  async function play(): Promise<AdOutcome> {
    const { AdMob } = await deps.load()
    let closed!: () => void
    const whenClosed = new Promise<void>((r) => (closed = r))
    const handles = await Promise.all([AdMob.addListener(DISMISSED, closed), AdMob.addListener(FAILED_TO_SHOW, closed)])
    loadedAt = null
    deps.pauseAudio()
    try {
      // Resolves when the reward is earned, with the ad still covering the game.
      await AdMob.showRewardVideoAd({ adId: deps.adId })
      await whenClosed
      return 'earned'
    } catch (e) {
      return (e as { code?: unknown } | null)?.code === CLOSED_EARLY ? 'skipped' : 'unavailable'
    } finally {
      for (const h of handles) void h.remove()
      await deps.whenBack()
      deps.resumeAudio()
    }
  }

  return {
    /** Asks for consent and tracking if still needed, then loads an ad ahead of time. */
    async prepare(): Promise<void> {
      if (await ready()) await fill()
    },
    async show(): Promise<AdOutcome> {
      if (!(await ready()) || !(await withTimeout(fill()))) return 'unavailable'
      const outcome = await play()
      void fill()
      return outcome
    },
    /** The player's region requires a way to change their ad consent later. */
    privacyOptionsRequired: () => privacyOptions,
    async showPrivacyOptions(): Promise<void> {
      const { AdMob } = await deps.load()
      await AdMob.showPrivacyOptionsForm()
    },
  }
}

export type AdMobAds = ReturnType<typeof createAdMobAds>
