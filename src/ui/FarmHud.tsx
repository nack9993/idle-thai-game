import { useEffect } from 'preact/hooks'
import { FARMHAND, INGREDIENT, PLANT_RIPE } from '../art/farm'
import { ICON, LOCK } from '../art/pixels'
import { buyFarmUpgrade, canAfford, harvestAll, hireFarmhand, levelUpSpot, sellIngredient } from '../core/actions'
import { BASE_PANTRY_CAP, CROPS, dishFor, FARM_UPGRADES, locationIngredients, MAX_FARM_LEVEL, pensFor } from '../core/data'
import type { Decimal } from '../core/decimal'
import {
  buyCost, canGrow, type FarmSpot, hasPlant, farmhandCost, farmUpgradeCost, isInDemand, isSpotStuck, levelUpCost, pantryCap, pileCap, pileFor, pileFull, pileOf, plotPlant,
  ripeCount, sellPrice, spotCrop, spotLevel, stuckIngredients, unlockingDish,
} from '../core/farm'
import type { AnimalId, FarmUpgradeId, GameState, IngredientId } from '../core/types'
import { cuesFromTap, feedback } from '../app/feedback'
import { tapSeed } from '../app/seedTray'
import { FARM_OVERLAY, farmLayout, farmPx, OBJECT_LABEL_ROOM } from '../render/farmLayout'
import { frame, type Rect, uiZoom } from '../render/layout'
import { formatCash, formatCashFine } from './format'
import { getLang, type I18nKey, t } from './i18n'
import { PixelIcon } from './PixelIcon'
import { useViewport } from './useViewport'
import { act, actCue, applySeedTap, controller, type FarmObject, farmPopover, farmTip, harvestOrAsk, safeInsets, seedTray, version } from './store'

const PEN_NAME: Record<AnimalId, I18nKey> = { pork: 'penPork', poultry: 'penPoultry', shrimp: 'penShrimp', oyster: 'penOyster', duck: 'penDuck', crab: 'penCrab' }
/** The buildings with a name plate; the farmhand speaks for themselves. */
const PLATES = { barn: 'barn' } as const satisfies Partial<Record<FarmObject, I18nKey>>
/** How long a locked pen's reason stays up, and how close its middle may get to the screen's edge (HUD units). */
const TIP_MS = 2500
const TIP_EDGE = 92
/** How long each full ingredient shows in the farmhand's bubble. */
const BUBBLE_TURN_MS = 1500

const ingName = (id: IngredientId) => t(`ing_${id}` as I18nKey)

/** Grow time as a seed button shows it, "0:30", like the countdowns on the pens. */
function growText(sec: number): string {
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

/** The overlay over the farm scene: cash, pantry, labels on the scene, the seed tray and upgrades. */
export function FarmHud() {
  void version.value
  const s = controller().state
  const { w, h } = useViewport()
  const pens = pensFor(s.locationIndex)
  const L = farmLayout(w, h, safeInsets.value, pens)
  const z = uiZoom(w, h)
  // Scene rects are CSS pixels; the HUD is laid out at 1/zoom and scaled down.
  const at = (r: Rect) => ({ left: `${r.x / z}px`, top: `${r.y / z}px`, width: `${r.w / z}px`, height: `${r.h / z}px` })
  const tray = seedTray.value
  const tip = farmTip.value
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
          <span class="cash-amount">{formatCash(s.cash)}</span>
        </div>
        <h2 class="farm-title">{t('farmTitle')}</h2>
      </header>

      <PantryBoard s={s} />

      {pens.map((a) => (
        <div key={a} class="farm-pen-label" style={at(L.pens[a]!)}>
          {s.farm.pens[a].level > 0 && <SpotTags s={s} spot={{ pen: a }} />}
          {s.farm.pens[a].level === 0 &&
            (canGrow(s, a) ? (
              <span class={`farm-pen-verb${canAfford(s, buyCost(s, a)) ? '' : ' poor'}`}>
                {t('buyLabel')} {formatCash(buyCost(s, a))}
              </span>
            ) : (
              <span class="farm-pen-lock" role="img" aria-label={`${t(PEN_NAME[a])}: ${lockHint(s, a)}`}>
                <PixelIcon sprite={LOCK} scale={L.pens[a]!.h / z < 90 ? 3 : 4} />
              </span>
            ))}
        </div>
      ))}

      {(Object.keys(PLATES) as (keyof typeof PLATES)[]).map((id) => (
        <div key={id} class="farm-object-label" style={at(L[id])}>
          <span>{t(PLATES[id])}</span>
        </div>
      ))}

      {tray && <div class="farm-aim" style={at(L.plots[tray.plot])} />}

      {L.plots.map((r, i) =>
        s.farm.plots[i]?.crop ? (
          <div key={i} class="farm-plot-tags" style={at(r)}>
            <SpotTags s={s} spot={{ plot: i }} />
          </div>
        ) : null,
      )}

      {shown && (
        <button
          class="farm-stuck-bubble"
          style={{ left: `${(L.sign.x + L.sign.w / 2) / z}px`, top: `${headY / z}px` }}
          aria-label={t('farmhandWaiting')}
          onClick={() => {
            seedTray.value = null
            farmPopover.value = 'sign'
          }}
        >
          <PixelIcon sprite={INGREDIENT[shown]} scale={2} />
          <span>{t('shelfFull')}!</span>
        </button>
      )}

      {ripe >= 2 && (
        <button
          class="farm-harvest-all"
          style={{ top: `${(L.field.y - 15) / z}px` }}
          onClick={() => harvestOrAsk('all', () => feedback.emitAll(cuesFromTap(act(harvestAll))))}
        >
          {t('harvestAll')} ({ripe})
        </button>
      )}

      {tray && <SeedTrayBar s={s} />}
      {tip && L.pens[tip.pen] && <PenTip key={tip.pen} s={s} pen={tip.pen} x={(L.pens[tip.pen]!.x + L.pens[tip.pen]!.w / 2) / z} y={(L.pens[tip.pen]!.y + L.pens[tip.pen]!.h * 0.62) / z} width={w / z} />}
      <UpgradePopover s={s} />
    </div>
  )
}

function PantryBoard({ s }: { s: GameState }) {
  const cap = pantryCap(s)
  const shown = locationIngredients(s.locationIndex).filter((id) => s.pantry[id] > 0 || isInDemand(s, id))
  if (shown.length === 0) return null
  return (
    <ul
      class="pantry"
      aria-label={t('farmTitle')}
      style={{ top: `calc(var(--safe-top) + ${FARM_OVERLAY.pantryTop}px)`, height: `${FARM_OVERLAY.pantryH}px` }}
    >
      {/* Only what is in stock or an open dish here needs, so a zero always means "run out"; leftovers are in the pantry tab. */}
      {shown.map((id) => {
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

/** Why a tapped pen is locked, over the pen for a moment. */
function PenTip({ s, pen, x, y, width }: { s: GameState; pen: AnimalId; x: number; y: number; width: number }) {
  const tip = farmTip.value
  useEffect(() => {
    const timer = setTimeout(() => (farmTip.value = null), TIP_MS)
    return () => clearTimeout(timer)
  }, [tip])
  return (
    <div class="farm-tip" role="status" style={{ left: `${Math.min(width - TIP_EDGE, Math.max(TIP_EDGE, x))}px`, top: `${y}px` }}>
      <b>{t(PEN_NAME[pen])}</b>
      {lockHint(s, pen)}
    </div>
  )
}

/** The plant of the plot just tapped, to buy. */
function SeedTrayBar({ s }: { s: GameState }) {
  // Subscribe: signals skip re-rendering a child whose props (the same state object) look unchanged.
  void version.value
  const tray = seedTray.value
  if (!tray) return null
  // Each plot grows its own plant.
  const plant = plotPlant(s, tray.plot)
  const plants = plant ? [plant] : []
  // A plot whose plant can't be bought says why at once.
  const look = tray.look ?? (plant && (!canGrow(s, plant) || hasPlant(s, plant)) ? plant : null)
  return (
    <div class="seed-tray" style={{ bottom: `calc(var(--safe-bottom) + ${FARM_OVERLAY.trayBottom}px)`, height: `${FARM_OVERLAY.trayH}px` }}>
      <div class="seed-say" aria-live="polite">
        {!look ? t('tutSeed') : `${ingName(look)} · ${hasPlant(s, look) ? t('farmOwned') : lockHint(s, look)}`}
      </div>
      <div class="seeds">
        {plants.map((id) => {
          const owned = hasPlant(s, id)
          const locked = !canGrow(s, id) || owned
          const price = buyCost(s, id)
          return (
            <button
              key={id}
              class={`seed-btn${locked ? ' locked' : canAfford(s, price) ? '' : ' poor'}`}
              data-tut={locked ? undefined : 'seed-open'}
              aria-label={
                locked ? `${ingName(id)}: ${owned ? t('farmOwned') : lockHint(s, id)}` : `${t('plantLabel')} ${ingName(id)} ${formatCash(price)}, 1 / ${growText(CROPS[id].growSec)}`
              }
              onClick={() => applySeedTap(tapSeed(tray, id, !locked))}
            >
              <PixelIcon sprite={PLANT_RIPE[id]} scale={2} />
              {owned ? <span class="seed-time">{t('farmOwnedShort')}</span> : locked ? <PixelIcon sprite={LOCK} scale={2} class="seed-lock" /> : <span class="seed-time">{formatCash(price)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Over a bought plant or animal: what has piled up (or that its shelf is full) and its level, which opens its card. */
function SpotTags({ s, spot }: { s: GameState; spot: FarmSpot }) {
  const crop = spotCrop(s, spot)
  if (!crop) return null
  const level = spotLevel(s, spot)
  const stuck = isSpotStuck(s, spot)
  const name = ingName(crop)
  return (
    <>
      <span class={`farm-pile-tag${stuck ? ' stuck' : pileFull(s, spot) ? ' full' : ''}`} aria-hidden="true">
        {stuck ? t('shelfFull') : `${pileOf(s, spot)}/${pileCap(level)}`}
      </span>
      <button
        class="farm-lv-btn"
        aria-label={`${name} Lv${level}`}
        onClick={() => {
          seedTray.value = null
          farmPopover.value = spot
        }}
      >
        Lv{level}
      </button>
    </>
  )
}

/** Stat of the barn at a tier (tiers are totals; 0 = base). */
function barnStat(tier: number): string {
  return String(tier === 0 ? BASE_PANTRY_CAP : FARM_UPGRADES.barn.tiers[tier - 1].value)
}

function UpgradePopover({ s }: { s: GameState }) {
  const id = farmPopover.value
  if (!id) return null
  const close = () => (farmPopover.value = null)
  if (typeof id === 'object') return <SpotCard s={s} spot={id} close={close} />
  const up: FarmUpgradeId = 'barn'
  const [tier, max] = id === 'sign' ? [s.farm.hasFarmhand ? 1 : 0, 1] : [s.farm[up], FARM_UPGRADES[up].tiers.length]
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
    title = t('barn')
    const now = barnStat(tier)
    desc = `${t('barnDesc')} ${maxed ? now : `${now} → ${barnStat(tier + 1)}`}`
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

/** A plant's or animal's card: what it makes per cycle, how often, how much it holds, and its next level. */
function SpotCard({ s, spot, close }: { s: GameState; spot: FarmSpot; close: () => void }) {
  const crop = spotCrop(s, spot)
  if (!crop) return null
  const level = spotLevel(s, spot)
  const maxed = level >= MAX_FARM_LEVEL
  const cost = levelUpCost(s, spot)
  const title = `${ingName(crop)} Lv${level}`
  return (
    <div class="modal-backdrop farm-pop-backdrop" onClick={close}>
      <section class="panel farm-pop" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2 class="panel-title">
          <span class="title-swap">
            {title} <span class="tier-pips">{pips(level, MAX_FARM_LEVEL)}</span>
          </span>
          <button class="close" aria-label={t('close')} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>
        <dl class="farm-spot-stats">
          <div>
            <dt>{t('perCycle')}</dt>
            <dd>{maxed ? level : `${level} → ${level + 1}`}</dd>
          </div>
          <div>
            <dt>{t('everyLabel')}</dt>
            <dd>{growText(CROPS[crop].growSec)}</dd>
          </div>
          <div>
            <dt>{t('pileLabel')}</dt>
            <dd>{maxed ? pileCap(level) : `${pileCap(level)} → ${pileCap(level + 1)}`}</dd>
          </div>
        </dl>
        <p>{t('farmLevelDesc')}</p>
        <div class="actions">
          <button class="btn buy" disabled={maxed || !canAfford(s, cost)} onClick={() => void actCue('buy', (x) => levelUpSpot(x, spot))}>
            {maxed ? <span class="btn-verb">{t('maxed')}</span> : <span class="btn-price">{formatCash(cost)}</span>}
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
          // What is waiting on the farm, so it all fits.
          const k = Math.max(1, pileFor(s, id))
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
