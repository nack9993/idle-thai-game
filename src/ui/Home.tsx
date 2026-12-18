import { Capacitor } from '@capacitor/core'
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { COIN, GEAR, MOON, PENCIL, PIN, STAR, SUN } from '../art/pixels'
import { LOCATIONS } from '../core/data'
import { dayNumber, hourOfDay, isNight } from '../core/daytime'
import { feedback } from '../app/feedback'
import type { SaveSummary } from '../app/saveSync'
import { HAPTICS_KEY, hapticsEnabled, setHapticsEnabled } from '../platform/haptics'
import { ads } from '../platform/rewards'
import { CART_H, CART_W, frame, roofSignRect, uiZoom } from '../render/layout'
import { setSoundEnabled, SOUND_KEY, soundEnabled } from '../platform/sound'
import { localStorageStore } from '../platform/storage'
import { formatCash } from './format'
import { getLang, LANG_KEY, type Lang, setLang, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { restartTutorial } from './Tutorial'
import { useViewport } from './useViewport'
import { account, bump, type CloudActions, cloudActions, cloudTooNew, controller, homeOpen, lastSync, isNewGame, nameDialog, pendingOffline, safeInsets, startPlaying, storyOpen, version } from './store'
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

/** The logo's art is 3:2; its wooden plank ends this far down it. */
const LOGO_RATIO = 640 / 960
const LOGO_PLANK_BOTTOM = 0.91

/**
 * Where the title screen sits over the live street, in HUD px: the logo is hung so its plank covers
 * the cart's roof sign, and the street from the sign down to the cart's wheels is left undimmed.
 * On short screens the logo shrinks to keep clear of the notch.
 */
export function homeLayout(w: number, h: number, safeTop: number, dpr = 1) {
  const z = uiZoom(w, h)
  const f = frame(w, h, dpr)
  const sign = roofSignRect(f)
  const signBottom = (sign.y + sign.h) / z
  const minTop = safeTop / z + 8
  let logoW = Math.min(420, Math.max(240, (CART_W * f.px * 1.12) / z))
  let logoTop = signBottom - LOGO_PLANK_BOTTOM * logoW * LOGO_RATIO
  if (logoTop < minTop) {
    logoW = Math.max(200, (signBottom - minTop) / LOGO_PLANK_BOTTOM / LOGO_RATIO)
    logoTop = minTop
  }
  return { logoW, logoTop, sceneTop: sign.y / z, sceneBottom: ((f.cartY + CART_H) * f.px) / z }
}

/** The game's logo, dropped in from above onto the cart's roof. */
function Sign() {
  return (
    <div class="home-hang">
      <h1 id="home-title" class="home-title">
        <img class="home-logo" src={logoUrl} alt={t('gameTitle')} width={960} height={640} draggable={false} />
      </h1>
    </div>
  )
}

/** A save as receipt paper: where the shop stands, with cash as the total. `head` fills the top line. */
export function ReceiptPaper({ summary, head, pinned = false }: { summary: Pick<SaveSummary, 'locationIndex' | 'stars' | 'cash'>; head?: ComponentChildren; pinned?: boolean }) {
  const loc = LOCATIONS[summary.locationIndex]
  const th = getLang() === 'th'
  return (
    <div class="home-receipt-paper">
      <div class="home-receipt-head">{head}</div>
      {pinned ? (
        <div class="home-receipt-place">
          <PixelIcon sprite={PIN} scale={2} />
          <span class="home-receipt-place-name">{th ? loc.nameTh : loc.nameEn}</span>
          <small class="home-receipt-alt">· {th ? loc.nameEn : loc.nameTh}</small>
        </div>
      ) : (
        <>
          <b class="home-receipt-loc">{th ? loc.nameTh : loc.nameEn}</b>
          <small class="home-receipt-alt">{th ? loc.nameEn : loc.nameTh}</small>
        </>
      )}
      <div class="home-receipt-total">
        <span class="home-receipt-stars" aria-label={`${summary.stars} ${t('stars')}`}>
          <PixelIcon sprite={STAR} scale={2} />
          {summary.stars}
        </span>
        <span class="home-receipt-cash">
          <PixelIcon sprite={COIN} scale={2} />
          {formatCash(summary.cash)}
        </span>
      </div>
    </div>
  )
}

/** The saved game as a receipt, with the shop name and day on top. */
function Receipt() {
  const s = controller().state
  const night = isNight(hourOfDay(s.worldTimeSec))
  return (
    <div class="home-receipt">
      <ReceiptPaper
        summary={s}
        pinned
        head={
          <>
            <span class="home-receipt-name">
              <span class="home-receipt-shop">{shopNameOrDefault(s.shopName, getLang())}</span>
              <button class="home-rename" aria-label={t('rename')} title={t('rename')} onClick={() => (nameDialog.value = 'rename')}>
                <PixelIcon sprite={PENCIL} scale={2} />
              </button>
            </span>
            <span class="home-receipt-day">
              <PixelIcon sprite={night ? MOON : SUN} scale={2} />
              {t('day')} {dayNumber(s.worldTimeSec)}
            </span>
          </>
        }
      />
    </div>
  )
}

/** Sign in with Apple is offered on iOS and the web, not on Android. */
const APPLE_SHOWN = Capacitor.getPlatform() !== 'android'

function syncTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(getLang() === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit' })
}

/** Who is signed in, when the save last reached the cloud, and link or sign-out buttons. */
function AccountRow({ actions, busy, setBusy }: { actions: CloudActions; busy: boolean; setBusy: (busy: boolean) => void }) {
  // Subscribe: signals skip re-rendering when no prop changed, which would miss a language switch.
  void version.value
  const [failed, setFailed] = useState(false)
  const a = account.value
  const synced = lastSync.value
  const run = async (fn: () => Promise<'done' | 'failed' | void>) => {
    setBusy(true)
    setFailed(false)
    try {
      setFailed((await fn()) === 'failed')
    } finally {
      setBusy(false)
    }
  }
  const who = !a || a.anonymous ? t('guest') : (a.email ?? (a.provider === 'apple' ? 'Apple' : 'Google'))
  return (
    <div class="settings-row account-row">
      <span>{t('account')}</span>
      <div class="account-side">
        <span class="account-who">{who}</span>
        {synced !== null && (
          <small class="account-note">
            {t('lastSync')} {syncTime(synced)}
          </small>
        )}
        {a && (
          <div class="account-btns">
            {a.anonymous ? (
              <>
                {APPLE_SHOWN && (
                  <button class="btn account-btn" disabled={busy} onClick={() => void run(() => actions.link('apple'))}>
                    <span class="btn-verb">{t('linkApple')}</span>
                  </button>
                )}
                <button class="btn account-btn" disabled={busy} onClick={() => void run(() => actions.link('google'))}>
                  <span class="btn-verb">{t('linkGoogle')}</span>
                </button>
              </>
            ) : (
              <button class="btn account-btn" disabled={busy} onClick={() => void run(() => actions.signOut())}>
                <span class="btn-verb">{t('signOut')}</span>
              </button>
            )}
          </div>
        )}
        {failed && <small class="account-note warn">{t('linkFailed')}</small>}
        {cloudTooNew.value && <small class="account-note warn">{t('updateApp')}</small>}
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
    const actions = cloudActions.value
    await (actions ? actions.reset() : controller().reset())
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

const HOLD_MS = 1500

/** Account deletion: hold to confirm, then the provider's re-sign-in, then everything is erased. */
function DeleteAccountConfirm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { item: shown, leaving } = usePresence(open ? true : null)
  const [stage, setStage] = useState<'confirm' | 'working' | 'failed' | 'done'>('confirm')
  const [hold, setHold] = useState(0)
  const [timer, setTimer] = useState<ReturnType<typeof setInterval> | null>(null)
  // Read inside the hold interval, which would otherwise see the `open` of the render that started it.
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    if (open) setStage('confirm')
    else if (timer) {
      // Closed mid-hold (Escape, backdrop): the release never arrives, so stop the hold here.
      clearInterval(timer)
      setTimer(null)
    }
    setHold(0)
  }, [open])
  useEffect(() => () => {
    if (timer) clearInterval(timer)
  }, [timer])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stage !== 'working' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, stage])
  if (!shown) return null

  const erase = async () => {
    // Never start a deletion the player can no longer see.
    if (!openRef.current) return
    setStage('working')
    const actions = cloudActions.value
    const r = actions ? await actions.deleteAccount() : 'failed'
    if (r === 'cancelled') {
      setStage('confirm')
      return
    }
    if (r === 'failed') {
      setStage('failed')
      return
    }
    isNewGame.value = true
    restartTutorial()
    pendingOffline.value = null
    bump()
    setStage('done')
  }
  const startHold = () => {
    if (timer || stage !== 'confirm') return
    const t0 = Date.now()
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / HOLD_MS)
      setHold(p)
      if (p >= 1 || !openRef.current) {
        clearInterval(id)
        setTimer(null)
        setHold(0)
        if (p >= 1) void erase()
      }
    }, 30)
    setTimer(id)
  }
  const endHold = () => {
    if (!timer) return
    clearInterval(timer)
    setTimer(null)
    setHold(0)
  }
  const holdKey = (e: KeyboardEvent, down: boolean) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    if (down && !e.repeat) startHold()
    if (!down) endHold()
  }
  const title = stage === 'done' ? t('deleteDoneTitle') : stage === 'failed' ? t('deleteFailedTitle') : stage === 'working' ? t('deleteWorking') : t('deleteAsk')
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && stage !== 'working' && onClose()}>
      <div class="panel modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-body">
        <h2 id="delete-title" class="panel-title">{title}</h2>
        <div class="panel-body">
          {stage === 'confirm' && (
            <>
              <p id="delete-body">{t('deleteBody')}</p>
              <ul class="delete-list">
                <li>{t('deleteCloud')}</li>
                <li>{t('deleteLink')}</li>
                <li>{t('deleteLocal')}</li>
              </ul>
              <div class="actions">
                <button class="btn" onClick={onClose}>
                  <span class="btn-verb">{t('cancel')}</span>
                </button>
                <button
                  class="btn go hold-btn"
                  style={{ '--hold': `${Math.round(hold * 100)}%` }}
                  onPointerDown={startHold}
                  onPointerUp={endHold}
                  onPointerLeave={endHold}
                  onPointerCancel={endHold}
                  onKeyDown={(e) => holdKey(e, true)}
                  onKeyUp={(e) => holdKey(e, false)}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <span class="btn-verb">{t('deleteHold')}</span>
                </button>
              </div>
              <small class="delete-hint">{t('deleteHint')}</small>
            </>
          )}
          {stage === 'working' && <p id="delete-body">{t('deleteWait')}</p>}
          {stage === 'failed' && (
            <>
              <p id="delete-body">{t('deleteFailedBody')}</p>
              <div class="actions">
                <button class="btn" onClick={onClose}>
                  <span class="btn-verb">{t('cancel')}</span>
                </button>
                <button class="btn go" onClick={() => void erase()}>
                  <span class="btn-verb">{t('retry')}</span>
                </button>
              </div>
            </>
          )}
          {stage === 'done' && (
            <>
              <p id="delete-body">{t('deleteDoneBody')}</p>
              <div class="actions">
                <button class="btn" onClick={onClose}>
                  <span class="btn-verb">{t('ok')}</span>
                </button>
              </div>
            </>
          )}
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
function Settings({ open, onClose, onReset, onDeleteAccount }: { open: boolean; onClose: () => void; onReset: (() => void) | null; onDeleteAccount: () => void }) {
  const replay = () => {
    onClose()
    storyOpen.value = 'replay'
  }
  const { item: shown, leaving } = usePresence(open ? true : null)
  // Linking or signing out: the account must not be deleted meanwhile.
  const [accountBusy, setAccountBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!shown) return null
  const lang = getLang()
  const actions = cloudActions.value
  const canDelete = actions !== null && account.value !== null && !account.value.anonymous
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
          {actions && <AccountRow actions={actions} busy={accountBusy} setBusy={setAccountBusy} />}
          {ads?.privacyOptionsRequired() && (
            <div class="settings-row">
              <span>{t('adPrivacy')}</span>
              <button class="btn settings-story" onClick={() => void ads?.showPrivacyOptions().catch(() => {})}>
                <span class="btn-verb">{t('adPrivacyOpen')}</span>
              </button>
            </div>
          )}
          <div class="settings-row">
            <span>{t('storyLabel')}</span>
            <button class="btn settings-story" onClick={replay}>
              <span class="btn-verb">{t('storyReplay')}</span>
            </button>
          </div>
          {(onReset || canDelete) && (
            <div class="settings-danger">
              {onReset && (
                <button class="home-reset" onClick={onReset}>
                  {t('newGame')}
                </button>
              )}
              {canDelete && (
                <button class="home-reset" disabled={accountBusy} onClick={onDeleteAccount}>
                  {t('deleteAccount')}
                </button>
              )}
            </div>
          )}
          <button class="btn settings-done" onClick={onClose}>
            <span class="btn-verb">{t('done')}</span>
          </button>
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
  const [deleting, setDeleting] = useState(false)
  const { w, h } = useViewport()
  if (!shown) return null
  const fresh = isNewGame.value
  const L = homeLayout(w, h, safeInsets.value.top, devicePixelRatio)
  const place = {
    '--logo-w': `${L.logoW}px`,
    '--logo-top': `${L.logoTop}px`,
    '--scene-top': `${L.sceneTop}px`,
    '--scene-bottom': `${L.sceneBottom}px`,
  }
  return (
    <div class={`home${leaving ? ' leaving' : ''}`} style={place} role="dialog" aria-modal="true" aria-labelledby="home-title">
      <Sign />

      <button class="home-gear" aria-label={t('settings')} title={t('settings')} onClick={() => setSettings(true)} disabled={leaving}>
        <PixelIcon sprite={GEAR} scale={2} />
      </button>

      <div class="home-bottom">
        {fresh ? <p class="home-tagline">{t('tagline')}</p> : <Receipt />}

        <button class="home-play" onClick={fresh ? () => (storyOpen.value = 'new') : startPlaying} disabled={leaving}>
          <span class="home-play-text">{fresh ? t('start') : t('play')}</span>
        </button>
      </div>

      <Settings
        open={settings}
        onClose={() => setSettings(false)}
        onDeleteAccount={() => {
          setSettings(false)
          setDeleting(true)
        }}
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
      <DeleteAccountConfirm open={deleting} onClose={() => setDeleting(false)} />
    </div>
  )
}
