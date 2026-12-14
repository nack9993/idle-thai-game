import { useEffect, useState } from 'preact/hooks'
import { COIN, MOON, STAR, SUN } from '../art/pixels'
import { LOCATIONS } from '../core/data'
import { dayNumber, hourOfDay, isNight } from '../core/daytime'
import { feedback } from '../app/feedback'
import { HAPTICS_KEY, hapticsEnabled, setHapticsEnabled } from '../platform/haptics'
import { setSoundEnabled, SOUND_KEY, soundEnabled } from '../platform/sound'
import { localStorageStore } from '../platform/storage'
import { formatCash } from './format'
import { getLang, LANG_KEY, type Lang, setLang, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { restartTutorial } from './Tutorial'
import { bump, controller, homeOpen, isNewGame, nameDialog, pendingOffline, startPlaying, version } from './store'
import { shopNameOrDefault } from '../core/shopName'

/** Must cover the longest `.home.leaving` animation in hud.css. */
const HOME_EXIT_MS = 440

/** Bulbs across the top and bottom of the sign's frame, and between the corners down each side. */
const BULBS_X = 11
const BULBS_Y = 3

type Bulb = { x: number; y: number }

/** Bulb centres in % of the frame, clockwise from the top-left corner so the chase runs around the sign. */
const BULBS: readonly Bulb[] = (() => {
  const out: Bulb[] = []
  const across = (k: number) => (k / (BULBS_X - 1)) * 100
  const down = (k: number) => ((k + 1) / (BULBS_Y + 1)) * 100
  for (let k = 0; k < BULBS_X; k++) out.push({ x: across(k), y: 0 })
  for (let k = 0; k < BULBS_Y; k++) out.push({ x: 100, y: down(k) })
  for (let k = BULBS_X - 1; k >= 0; k--) out.push({ x: across(k), y: 100 })
  for (let k = BULBS_Y - 1; k >= 0; k--) out.push({ x: 0, y: down(k) })
  return out
})()

function changeLang(lang: Lang) {
  if (lang === getLang()) return
  setLang(lang)
  document.documentElement.lang = lang
  void localStorageStore.set(LANG_KEY, lang)
  bump()
}

function setHaptics(on: boolean) {
  setHapticsEnabled(on)
  void localStorageStore.set(HAPTICS_KEY, on ? 'on' : 'off')
  // Turning it on gives a buzz, so the player knows what it does.
  if (on) feedback.emit('tap')
  bump()
}

function setSound(on: boolean) {
  setSoundEnabled(on)
  void localStorageStore.set(SOUND_KEY, on ? 'on' : 'off')
  if (on) feedback.emit('tap')
  bump()
}

/** The shop's name sign, hung on chains and ringed with chasing market bulbs. */
function Sign() {
  return (
    <div class="home-hang">
      <div class="home-sign">
        <span class="home-bulbs" aria-hidden="true">
          {BULBS.map((b, i) => (
            <i key={i} class={`p${i % 3}`} style={{ left: `${b.x}%`, top: `${b.y}%` }} />
          ))}
        </span>
        <h1 id="home-title" class="home-title">
          {t('gameTitle')}
          <span class="home-title-idle">IDLE</span>
        </h1>
        <p class="home-tagline">{t('tagline')}</p>
      </div>
    </div>
  )
}

/** The saved game as a receipt: where the shop stands, with cash as the total. */
function Receipt() {
  const s = controller().state
  const loc = LOCATIONS[s.locationIndex]
  const night = isNight(hourOfDay(s.worldTimeSec))
  const th = getLang() === 'th'
  return (
    <div class="home-receipt">
      <div class="home-receipt-paper">
        <div class="home-receipt-head">
          <span class="home-receipt-name">
            {shopNameOrDefault(s.shopName)}
            <button class="home-rename" onClick={() => (nameDialog.value = 'rename')}>
              {t('rename')}
            </button>
          </span>
          <span class="home-receipt-day">
            <PixelIcon sprite={night ? MOON : SUN} scale={2} />
            {t('day')} {dayNumber(s.worldTimeSec)}
          </span>
        </div>
        <b class="home-receipt-loc">{th ? loc.nameTh : loc.nameEn}</b>
        <small class="home-receipt-alt">{th ? loc.nameEn : loc.nameTh}</small>
        <div class="home-receipt-total">
          <span class="home-receipt-stars" aria-label={`${s.stars} ${t('stars')}`}>
            <PixelIcon sprite={STAR} scale={2} />
            {s.stars}
          </span>
          <span class="home-receipt-cash">
            <PixelIcon sprite={COIN} scale={2} />
            {formatCash(s.cash)}
          </span>
        </div>
      </div>
    </div>
  )
}

/** Asks before a save is erased. */
function ResetConfirm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { item: shown, leaving } = usePresence(open ? true : null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!shown) return null
  const erase = async () => {
    setBusy(true)
    await controller().reset()
    isNewGame.value = true
    restartTutorial()
    pendingOffline.value = null
    setBusy(false)
    bump()
    onClose()
  }
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="panel modal" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" aria-describedby="reset-body">
        <h2 id="reset-title" class="panel-title">{t('resetAsk')}</h2>
        <div class="panel-body">
          <p id="reset-body">{t('resetBody')}</p>
          <div class="actions">
            <button class="btn" onClick={onClose} disabled={busy}>
              <span class="btn-verb">{t('cancel')}</span>
            </button>
            <button class="btn go" onClick={() => void erase()} disabled={busy}>
              <span class="btn-verb">{t('resetConfirm')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Title screen shown at launch, over the live shop. */
export function Home() {
  void version.value
  const { item: shown, leaving } = usePresence(homeOpen.value ? true : null, HOME_EXIT_MS)
  const [confirming, setConfirming] = useState(false)
  if (!shown) return null
  const fresh = isNewGame.value
  const lang = getLang()
  const haptics = hapticsEnabled()
  const sound = soundEnabled()
  return (
    <div class={`home${leaving ? ' leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="home-title">
      <Sign />

      <div class="home-bottom">
        {!fresh && <Receipt />}

        <button class="btn go home-play" onClick={fresh ? () => (nameDialog.value = 'start') : startPlaying} disabled={leaving}>
          <span class="home-play-text">{fresh ? t('start') : t('play')}</span>
        </button>

        <div class="home-foot">
          <div class="home-lang" role="group" aria-label={t('language')}>
            {(['th', 'en'] as const).map((l) => (
              <button key={l} class={lang === l ? 'on' : undefined} aria-pressed={lang === l} onClick={() => changeLang(l)}>
                {l === 'th' ? 'ไทย' : 'EN'}
              </button>
            ))}
          </div>
          <div class="home-lang">
            <button class={sound ? 'on' : undefined} aria-pressed={sound} onClick={() => setSound(!sound)}>
              {t('sound')}
            </button>
            <button class={haptics ? 'on' : undefined} aria-pressed={haptics} onClick={() => setHaptics(!haptics)}>
              {t('haptics')}
            </button>
          </div>
          {!fresh && (
            <button class="home-reset" onClick={() => setConfirming(true)}>
              {t('newGame')}
            </button>
          )}
        </div>
      </div>

      <ResetConfirm open={confirming} onClose={() => setConfirming(false)} />
    </div>
  )
}
