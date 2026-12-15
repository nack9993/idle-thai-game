import { useEffect, useState } from 'preact/hooks'
import { FARMHAND, INGREDIENT, PLANT_RIPE } from '../art/farm'
import { COIN, ICON, LOCK } from '../art/pixels'
import { buyFarmUpgrade, canAfford, harvestAll, hireFarmhand, sellIngredient } from '../core/actions'
import { BASE_PANTRY_CAP, CROPS, dishFor, FARM_UPGRADES, locationIngredients, pensFor, PLANT_IDS } from '../core/data'
import type { Decimal } from '../core/decimal'
import {
  canGrow, cropYield, farmhandCost, farmUpgradeCost, isInDemand, isPenStuck, isPlotStuck, pantryCap, ripeCount, sellPrice, stuckIngredients, unlockingDish,
} from '../core/farm'
import type { AnimalId, FarmUpgradeId, GameState, IngredientId, PlantId } from '../core/types'
import { cuesFromTap, feedback } from '../app/feedback'
import { FARM_OVERLAY, farmLayout, farmPx, OBJECT_LABEL_ROOM } from '../render/farmLayout'
import { frame, type Rect, uiZoom } from '../render/layout'
import { formatCash, formatCashFine } from './format'
import { getLang, type I18nKey, t } from './i18n'
import { PixelIcon } from './PixelIcon'
import { act, actCue, controller, type FarmObject, farmPopover, safeInsets, selectedSeed, version } from './store'

const PEN_NAME: Record<AnimalId, I18nKey> = { pork: 'penPork', poultry: 'penPoultry', shrimp: 'penShrimp', oyster: 'penOyster', duck: 'penDuck', crab: 'penCrab' }
/** What starting an empty pen is called. */
const PEN_VERB: Record<AnimalId, I18nKey> = { pork: 'feed', poultry: 'feed', shrimp: 'stockShrimp', oyster: 'stockShrimp', duck: 'feed', crab: 'stockShrimp' }
const OBJECTS: readonly FarmObject[] = ['barn', 'compost', 'sign']
/** How long each full ingredient shows in the farmhand's bubble. */
const BUBBLE_TURN_MS = 1500

const ingName = (id: IngredientId) => t(`ing_${id}` as I18nKey)

/** Grow time as the seed label shows it: "30 วิ" under a minute, else "1:30". */
function growText(sec: number): string {
  if (sec < 60) return `${sec} ${t('sec')}`
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

/** Why a seed or pen is locked: the dish here that opens it, or that no dish here uses it. */
function lockHint(s: GameState, id: IngredientId): string {
  const slot = unlockingDish(s, id)
  if (!slot) return t('farmLockedHere')
  const dish = dishFor(s.locationIndex, slot)
  return t('farmLockedOpen').replace('{dish}', getLang() === 'th' ? dish.nameTh : dish.nameEn)
}

const pips = (tier: number, max: number) => '●'.repeat(tier) + '○'.repeat(Math.max(0, max - tier))

/** Window size, so the labels follow the scene's layout on resize. */
function useViewport(): { w: number; h: number } {
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    const on = () => setSize({ w: innerWidth, h: innerHeight })
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return size
}

/** The overlay over the farm scene: cash, pantry, labels on the scene, the seed bar and upgrades. */
export function FarmHud() {
  void version.value
  const s = controller().state
  const { w, h } = useViewport()
  const pens = pensFor(s.locationIndex)
  const L = farmLayout(w, h, safeInsets.value, pens)
  const z = uiZoom(w, h)
  // Scene rects are CSS pixels; the HUD is laid out at 1/zoom and scaled down.
  const at = (r: Rect) => ({ left: `${r.x / z}px`, top: `${r.y / z}px`, width: `${r.w / z}px`, height: `${r.h / z}px` })
  const ripe = ripeCount(s)
  const stuck = stuckIngredients(s)
  // Where the farmhand's head is: the scene stands each building on its label room (see FarmScene.updateObjects).
  const px = farmPx(frame(w, h, devicePixelRatio).px, devicePixelRatio, L)
  const headY = L.sign.y + L.sign.h - OBJECT_LABEL_ROOM - FARMHAND.h * px
  // Several full shelves take turns in the bubble.
  const shown = stuck[Math.floor(Date.now() / BUBBLE_TURN_MS) % Math.max(1, stuck.length)]
  return (
    <div class="farm-hud">
      <header class="farm-top">
        <div class="bar cash" aria-live="off">
          <span class="medal">
            <span class="medal-face">
              <PixelIcon sprite={COIN} scale={3} />
            </span>
          </span>
          <span class="well">
            <span class="cash-amount">{formatCash(s.cash)}</span>
          </span>
        </div>
        <h2 class="farm-title">{t('farmTitle')}</h2>
      </header>

      <PantryBoard s={s} />

      {pens.map((a) => (
        <div key={a} class="farm-pen-label" style={at(L.pens[a]!)}>
          <span class="farm-pen-name">{t(PEN_NAME[a])}</span>
          {isPenStuck(s, a) && (
            <span class="farm-full-tag pen" aria-hidden="true">
              {t('shelfFull')}
            </span>
          )}
          {s.farm.pens[a].startedAtSec === null &&
            (canGrow(s, a) ? (
              <span class="farm-pen-verb">{t(PEN_VERB[a])}</span>
            ) : (
              <span class="farm-pen-verb locked">
                <PixelIcon sprite={LOCK} scale={2} />
                {lockHint(s, a)}
              </span>
            ))}
        </div>
      ))}

      {OBJECTS.map((id) => (
        <div key={id} class="farm-object-label" style={at(L[id])}>
          <span>
            {objectName(s, id)} {id !== 'sign' && <span class="tier-pips">{pips(...objectTier(s, id))}</span>}
          </span>
        </div>
      ))}

      {L.plots.map((r, i) =>
        isPlotStuck(s, i) ? (
          <span key={i} class="farm-full-tag" style={{ left: `${(r.x + r.w) / z}px`, top: `${r.y / z}px` }} aria-hidden="true">
            {t('shelfFull')}
          </span>
        ) : null,
      )}

      {shown && (
        <button
          class="farm-stuck-bubble"
          style={{ left: `${(L.sign.x + L.sign.w / 2) / z}px`, top: `${headY / z}px` }}
          aria-label={t('farmhandWaiting')}
          onClick={() => (farmPopover.value = 'sign')}
        >
          <PixelIcon sprite={INGREDIENT[shown]} scale={2} />
          <span>{t('shelfFull')}!</span>
        </button>
      )}

      {ripe >= 2 && (
        <button
          class="farm-harvest-all"
          style={{ top: `${(L.field.y - 15) / z}px` }}
          onClick={() => feedback.emitAll(cuesFromTap(act(harvestAll)))}
        >
          {t('harvestAll')} ({ripe})
        </button>
      )}

      <SeedBar s={s} />
      <UpgradePopover s={s} />
    </div>
  )
}

function PantryBoard({ s }: { s: GameState }) {
  const cap = pantryCap(s)
  return (
    <ul
      class="pantry"
      aria-label={t('farmTitle')}
      style={{ top: `calc(var(--safe-top) + ${FARM_OVERLAY.pantryTop}px)`, height: `${FARM_OVERLAY.pantryH}px` }}
    >
      {/* Only this location's ingredients: they fit one row; leftovers are in the pantry tab. */}
      {locationIngredients(s.locationIndex).map((id) => {
        const n = s.pantry[id]
        const short = n === 0 && isInDemand(s, id)
        const full = n >= cap
        return (
          <li key={id} class={short ? 'short' : full ? 'full' : undefined} title={`${ingName(id)} ${n}/${cap}`} aria-label={`${ingName(id)} ${n}/${cap}`}>
            <PixelIcon sprite={INGREDIENT[id]} scale={2} />
            <span class="pantry-n">{n}</span>
          </li>
        )
      })}
    </ul>
  )
}

function SeedBar({ s }: { s: GameState }) {
  // Subscribe: signals skip re-rendering a child whose props (the same state object) look unchanged.
  void version.value
  // In the order the dishes unlock, so the first dish's plants come first.
  const plants = locationIngredients(s.locationIndex).filter((id): id is PlantId => (PLANT_IDS as readonly string[]).includes(id))
  // A seed from the last location falls back to the first plant here that can be sown.
  const seed: PlantId = plants.includes(selectedSeed.value) ? selectedSeed.value : (plants.find((id) => canGrow(s, id)) ?? plants[0])
  useEffect(() => {
    if (selectedSeed.value !== seed) selectedSeed.value = seed
  }, [seed])
  const open = canGrow(s, seed)
  return (
    <div class="seed-bar" style={{ bottom: `calc(var(--safe-bottom) + ${FARM_OVERLAY.seedBarBottom}px)`, height: `${FARM_OVERLAY.seedBarH}px` }}>
      <div class="seeds">
        {plants.map((id) => {
          const locked = !canGrow(s, id)
          return (
            <button
              key={id}
              class={`seed-btn${locked ? ' locked' : ''}`}
              aria-pressed={seed === id}
              aria-label={locked ? `${ingName(id)}: ${lockHint(s, id)}` : `${t('plantLabel')} ${ingName(id)}`}
              onClick={() => (selectedSeed.value = id)}
            >
              <PixelIcon sprite={PLANT_RIPE[id]} scale={2} />
              {locked && <PixelIcon sprite={LOCK} scale={2} class="seed-lock" />}
            </button>
          )
        })}
      </div>
      <div class={`seed-info${open ? '' : ' locked'}`} aria-live="polite">
        {open ? (
          <>
            <span class="seed-verb">{t('plantLabel')}</span>
            <b>{ingName(seed)}</b>
            <span class="seed-stats">
              {growText(CROPS[seed].growSec)} · +{cropYield(s, seed)}
            </span>
          </>
        ) : (
          <>
            <b>{ingName(seed)}</b>
            <span class="seed-hint">{lockHint(s, seed)}</span>
          </>
        )}
      </div>
    </div>
  )
}

function objectName(s: GameState, id: FarmObject): string {
  if (id === 'barn') return t('barn')
  if (id === 'compost') return t('fertilizer')
  return s.farm.hasFarmhand ? t('farmhand') : t('hireFarmhand')
}

const UPGRADE_OF: Record<Exclude<FarmObject, 'sign'>, FarmUpgradeId> = { barn: 'barn', compost: 'fertilizer' }

function objectTier(s: GameState, id: FarmObject): [number, number] {
  if (id === 'sign') return [s.farm.hasFarmhand ? 1 : 0, 1]
  const up = UPGRADE_OF[id]
  return [s.farm[up], FARM_UPGRADES[up].tiers.length]
}

/** Stat of a farm upgrade at a tier (tiers are totals; 0 = base). */
function upgradeStat(up: FarmUpgradeId, tier: number): string {
  if (up === 'barn') return String(tier === 0 ? BASE_PANTRY_CAP : FARM_UPGRADES.barn.tiers[tier - 1].value)
  return `×${tier === 0 ? 1 : FARM_UPGRADES.fertilizer.tiers[tier - 1].value}`
}

function UpgradePopover({ s }: { s: GameState }) {
  const id = farmPopover.value
  if (!id) return null
  const close = () => (farmPopover.value = null)
  const [tier, max] = objectTier(s, id)
  const maxed = tier >= max
  let title: string
  let desc: string
  let cost: Decimal
  let buy: (x: GameState) => boolean
  if (id === 'sign') {
    title = t('farmhand')
    desc = t('farmhandDesc')
    cost = farmhandCost(s)
    buy = hireFarmhand
  } else {
    const up = UPGRADE_OF[id]
    title = id === 'barn' ? t('barn') : t('fertilizer')
    const now = upgradeStat(up, tier)
    desc = `${t(id === 'barn' ? 'barnDesc' : 'fertilizerDesc')} ${maxed ? now : `${now} → ${upgradeStat(up, tier + 1)}`}`
    cost = farmUpgradeCost(s, up)
    buy = (x) => buyFarmUpgrade(x, up)
  }
  return (
    <div class="modal-backdrop farm-pop-backdrop" onClick={close}>
      <section class="panel farm-pop" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 class="panel-title">
          <span class="title-swap">
            {title} <span class="tier-pips">{pips(tier, max)}</span>
          </span>
          <button class="close" aria-label={t('close')} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>
        <p>{desc}</p>
        {id === 'sign' && <StuckShelves s={s} />}
        <div class="actions">
          <button
            class="btn buy"
            disabled={maxed || !canAfford(s, cost)}
            onClick={() => {
              if (actCue('buy', buy)) close()
            }}
          >
            {maxed ? (
              <span class="btn-verb">{t(id === 'sign' ? 'hired' : 'maxed')}</span>
            ) : (
              <>
                {id === 'sign' && <span class="btn-verb">{t('hireFarmhand')}</span>}
                <span class="btn-price">{formatCash(cost)}</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  )
}

/** In the farmhand's popover: the full shelves holding it up, each with a sell button, and the barn. */
function StuckShelves({ s }: { s: GameState }) {
  const stuck = stuckIngredients(s)
  if (stuck.length === 0) return null
  const cap = pantryCap(s)
  const barnMaxed = s.farm.barn >= FARM_UPGRADES.barn.tiers.length
  return (
    <div class="farm-stuck">
      <p class="farm-stuck-why">{t('farmhandStuck')}</p>
      <ul>
        {stuck.map((id) => {
          // One harvest's worth, so the next one fits whole.
          const k = cropYield(s, id)
          return (
            <li key={id}>
              <PixelIcon sprite={INGREDIENT[id]} scale={2} />
              <b>{ingName(id)}</b>
              <span class="farm-stuck-n">
                {s.pantry[id]}/{cap}
              </span>
              <button
                class="btn buy"
                aria-label={`${t('sell')} ${ingName(id)} ${k}`}
                onClick={() => actCue('coins', (x) => sellIngredient(x, id, k) !== null)}
              >
                <span class="btn-verb">
                  {t('sell')} {k}
                </span>
                <span class="btn-price">{formatCashFine(sellPrice(s, id, k))}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!barnMaxed && (
        <button class="btn farm-stuck-barn" onClick={() => (farmPopover.value = 'barn')}>
          {t('growBarn')}
        </button>
      )}
    </div>
  )
}
