import { useState } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { TUTORIAL_DONE } from '../app/tutorial'
import { markAlbumSeen } from '../core/actions'
import { ALBUM_BONUS, ARCHETYPES, CHARACTER_IDS, CHARACTERS, STARTER_CHARACTERS, type CharacterId } from '../core/customers'
import { dishFor, LOCATIONS } from '../core/data'
import { albumMultiplier } from '../core/economy'
import type { GameState } from '../core/types'
import { ICON } from '../art/pixels'
import { nameOf, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { act, albumOpen, controller, metCards, nothingOpen, tutorialStep, version } from './store'

const FACE_FILES = import.meta.glob<string>('../assets/customers/*.webp', { eager: true, import: 'default' })

/** A customer's smiling face, cut from their cutscene art. */
export function faceOf(id: CharacterId): string {
  return FACE_FILES[`../assets/customers/${id}.webp`]
}

const nameOfChar = (id: CharacterId) => t(`cust_${id}`)
const groupOf = (id: CharacterId) => nameOf(ARCHETYPES.find((a) => a.id === CHARACTERS[id].archetypes[0])!)
/** The dish that brings this customer, in the player's language. */
const dishOf = (id: CharacterId) => nameOf(dishFor(CHARACTERS[id].unlock.location, CHARACTERS[id].unlock.station))
const placeOf = (id: CharacterId) => nameOf(LOCATIONS[CHARACTERS[id].unlock.location])
const fill = (text: string, vars: Record<string, string | number>) =>
  Object.entries(vars).reduce((out, [k, v]) => out.replace(`{${k}}`, String(v)), text)
/** Whole percent the album adds to income now, and with everyone in it. */
const bonusPct = (s: GameState) => Math.round((albumMultiplier(s) - 1) * 100)
const MAX_BONUS_PCT = Math.round(ALBUM_BONUS * (CHARACTER_IDS.length - STARTER_CHARACTERS.length) * 100)

/** Opens the album; glows with a count while someone new is in it. Hidden during the tutorial. */
export function AlbumButton() {
  void version.value
  if (tutorialStep.value < TUTORIAL_DONE) return null
  const fresh = controller().state.album.unseen.length
  return (
    <button
      class={`street-btn album-btn${fresh ? ' lit' : ''}`}
      data-tut="album"
      aria-haspopup="dialog"
      aria-label={fresh ? `${t('album')} (${fresh} ${t('mailNew')})` : t('album')}
      onClick={() => {
        feedback.emit('open')
        albumOpen.value = true
      }}
    >
      <span class="slot-label">{t('albumShort')}</span>
      {fresh > 0 && <span class="album-count" aria-hidden="true">{fresh}</span>}
    </button>
  )
}

/** The customer album: a notebook with a taped photo of each customer met, and a shadow with a hint for the rest. */
export function Album() {
  void version.value
  const { item: open, leaving } = usePresence(albumOpen.value || null)
  if (!open) return null
  return <AlbumBook leaving={leaving} />
}

function AlbumBook({ leaving }: { leaving: boolean }) {
  // Served counts move while the book is open.
  void version.value
  const s = controller().state
  const { met, served } = s.album
  // Who was new when the book opened keeps the mark until it closes.
  const [fresh] = useState(() => [...s.album.unseen])
  const [picked, setPicked] = useState<CharacterId>(() => fresh[0] ?? met[met.length - 1] ?? CHARACTER_IDS[0])
  const close = () => {
    if (leaving) return
    feedback.emit('close')
    act(markAlbumSeen)
    void controller().save()
    albumOpen.value = false
  }
  const pct = bonusPct(s)
  const sel = picked
  const selMet = met.includes(sel)
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <section class="album" role="dialog" aria-labelledby="album-title">
        <div class="album-rings" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => <i key={i} />)}
        </div>
        <h2 id="album-title" class="album-head">
          <span class="album-title">{t('album')}</span>
          <span class="album-tally">
            {met.length}<small>/{CHARACTER_IDS.length}</small>
          </span>
          <button class="close" aria-label={t('close')} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>
        <div class="album-page">
          <div class="album-bonus">
            <span class="hand">{t('albumIncome')}</span>
            <span class="album-meter" aria-hidden="true"><i style={{ width: `${(pct / MAX_BONUS_PCT) * 100}%` }} /></span>
            <b>+{pct}%</b>
          </div>
          <div class="album-grid">
            {CHARACTER_IDS.map((id) => {
              const isMet = met.includes(id)
              return (
                <button
                  key={id}
                  class={`polaroid${isMet ? '' : ' locked'}`}
                  aria-pressed={sel === id}
                  onClick={() => {
                    feedback.emit('tap')
                    setPicked(id)
                  }}
                >
                  <i class="tape" aria-hidden="true" />
                  <img src={faceOf(id)} alt={isMet ? nameOfChar(id) : t('albumUnknown')} draggable={false} />
                  {isMet ? (
                    <>
                      <span class="hand p-name">{nameOfChar(id)}</span>
                      <span class="p-served">{fill(t('albumServed'), { n: served[id] ?? 0 })}</span>
                    </>
                  ) : (
                    <span class="hand p-hint">{fill(t('albumHint'), { dish: dishOf(id), place: placeOf(id) })}</span>
                  )}
                  {fresh.includes(id) && <span class="new-tag">{t('albumNew')}</span>}
                </button>
              )
            })}
          </div>
          <div class="album-detail" aria-live="polite">
            <img class={selMet ? '' : 'locked'} src={faceOf(sel)} alt="" draggable={false} />
            <div>
              <b>{selMet ? `${nameOfChar(sel)} · ${groupOf(sel)}` : t('albumLocked')}</b>
              <small>
                {!selMet
                  ? fill(t('albumHintLine'), { dish: dishOf(sel), place: placeOf(sel) })
                  : `${fill(t('albumServedLine'), { n: served[sel] ?? 0 })} · ${
                      STARTER_CHARACTERS.includes(sel) ? t('albumStarter') : fill(t('albumBonusLine'), { p: ALBUM_BONUS * 100 })
                    }`}
              </small>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/** Welcome card for a customer served for the first time: their photo develops from shadow to colour. */
export function MetCard() {
  void version.value
  const id = nothingOpen() ? metCards.value[0] ?? null : null
  const { item: shown, leaving } = usePresence(id)
  if (!shown) return null
  const s = controller().state
  const next = () => {
    if (leaving) return
    metCards.value = metCards.value.filter((c) => c !== shown)
  }
  return (
    <div class={`modal-backdrop met-card${leaving ? ' leaving' : ''}`}>
      <div key={shown} class="met-inner" role="dialog" aria-labelledby="met-title" aria-describedby="met-line">
        <p class="met-title">{t('metTitle')}</p>
        <figure class="met-photo">
          <i class="tape" aria-hidden="true" />
          <img src={faceOf(shown)} alt="" draggable={false} />
          <figcaption>
            <h2 id="met-title" class={`hand${nameOfChar(shown).length > 14 ? ' long' : ''}`}>{nameOfChar(shown)}</h2>
            <small>{groupOf(shown)} · {fill(t('metCameFor'), { dish: dishOf(shown) })}</small>
          </figcaption>
        </figure>
        <p id="met-line" class="met-line">“{t(`custLine_${shown}`)}”</p>
        <p class="met-bonus">
          <b>+{ALBUM_BONUS * 100}%</b> {fill(t('metBonus'), { n: s.album.met.length, total: CHARACTER_IDS.length })}
        </p>
        <div class="actions">
          <button class="btn" onClick={() => {
            feedback.emit('open')
            next()
            albumOpen.value = true
          }}>{t('metOpenAlbum')}</button>
          <button class="btn buy" onClick={() => {
            feedback.emit('close')
            next()
          }}>
            {t('metContinue')}
          </button>
        </div>
      </div>
    </div>
  )
}
