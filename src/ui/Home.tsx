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
import { bump, controller, homeOpen, isNewGame, nameDialog, pendingOffline, startPlaying, storyOpen, version } from './store'
import { shopNameOrDefault } from '../core/shopName'
import logoUrl from '../assets/logo.webp'

/** Must cover the longest `.home.leaving` animation in hud.css. */
const HOME_EXIT_MS = 440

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

/** The game's logo, dropped in from above, with the tagline under it. */
function Sign() {
  return (
    <div class="home-hang">
      <h1 id="home-title" class="home-title">
        <img class="home-logo" src={logoUrl} alt={t('gameTitle')} width={960} height={640} draggable={false} />
      </h1>
      <p class="home-tagline">{t('tagline')}</p>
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

/** An on/off pair, so the current state is always shown, not implied by a toggle. */
function OnOff({ on, set, label }: { on: boolean; set: (on: boolean) => void; label: string }) {
  return (
    <div class="home-lang" role="group" aria-label={label}>
      <button class={on ? 'on' : undefined} aria-pressed={on} onClick={() => !on && set(true)}>
        {t('turnOn')}
      </button>
      <button class={!on ? 'on' : undefined} aria-pressed={!on} onClick={() => on && set(false)}>
        {t('turnOff')}
      </button>
    </div>
  )
}

/** Language, sound, haptics, and erasing the save, kept off the title screen. */
function Settings({ open, onClose, onReset }: { open: boolean; onClose: () => void; onReset: (() => void) | null }) {
  const replay = () => {
    onClose()
    storyOpen.value = 'replay'
  }
  const { item: shown, leaving } = usePresence(open ? true : null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!shown) return null
  const lang = getLang()
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="panel modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title" class="panel-title">{t('settings')}</h2>
        <div class="panel-body">
          <div class="settings-row">
            <span>{t('language')}</span>
            <div class="home-lang" role="group" aria-label={t('language')}>
              {(['th', 'en'] as const).map((l) => (
                <button key={l} class={lang === l ? 'on' : undefined} aria-pressed={lang === l} onClick={() => changeLang(l)}>
                  {l === 'th' ? 'ไทย' : 'EN'}
                </button>
              ))}
            </div>
          </div>
          <div class="settings-row">
            <span>{t('sound')}</span>
            <OnOff on={soundEnabled()} set={setSound} label={t('sound')} />
          </div>
          <div class="settings-row">
            <span>{t('haptics')}</span>
            <OnOff on={hapticsEnabled()} set={setHaptics} label={t('haptics')} />
          </div>
          <div class="settings-row">
            <span>{t('storyLabel')}</span>
            <button class="btn settings-story" onClick={replay}>
              <span class="btn-verb">{t('storyReplay')}</span>
            </button>
          </div>
          <div class="settings-foot">
            {onReset && (
              <button class="home-reset" onClick={onReset}>
                {t('newGame')}
              </button>
            )}
            <button class="btn" onClick={onClose}>
              <span class="btn-verb">{t('done')}</span>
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
  // Steps aside while the story plays, and while a new shop is named over the live street after it.
  const up = homeOpen.value && !storyOpen.value && nameDialog.value !== 'start'
  const { item: shown, leaving } = usePresence(up ? true : null, HOME_EXIT_MS)
  const [settings, setSettings] = useState(false)
  const [confirming, setConfirming] = useState(false)
  if (!shown) return null
  const fresh = isNewGame.value
  return (
    <div class={`home${leaving ? ' leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby="home-title">
      <Sign />

      <div class="home-bottom">
        {!fresh && <Receipt />}

        <div class="home-menu">
          <button class="btn go home-play" onClick={fresh ? () => (storyOpen.value = 'new') : startPlaying} disabled={leaving}>
            <span class="home-play-text">{fresh ? t('start') : t('play')}</span>
          </button>
          <button class="btn home-settings" onClick={() => setSettings(true)} disabled={leaving}>
            <span class="home-settings-text">{t('settings')}</span>
          </button>
        </div>
      </div>

      <Settings
        open={settings}
        onClose={() => setSettings(false)}
        onReset={
          fresh
            ? null
            : () => {
                setSettings(false)
                setConfirming(true)
              }
        }
      />
      <ResetConfirm open={confirming} onClose={() => setConfirming(false)} />
    </div>
  )
}
