import { useEffect, useRef, useState } from 'preact/hooks'
import { CHECK, DISH, ICON, LANDMARK, LOCK, STAR } from '../art/pixels'
import { prestige } from '../core/actions'
import { LOCATIONS, MENUS } from '../core/data'
import { D } from '../core/decimal'
import { canPrestige, prestigeStarsFor } from '../core/offline'
import { formatCash } from './format'
import { t } from './i18n'
import { BLOCK, legPoints, MAP_H, MAP_W, nodeAt, type Pt, pointAlong, riverX } from './mapLayout'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { actCue, controller, mapOpen, onPrestige, version } from './store'

const DRIVE_MS = 1600
const LAST = LOCATIONS.length - 1

type NodeState = 'past' | 'here' | 'next' | 'locked'

function stateOf(i: number, cur: number): NodeState {
  if (i < cur) return 'past'
  if (i === cur) return 'here'
  return i === cur + 1 ? 'next' : 'locked'
}

const pathOf = (pts: readonly Pt[]) => pts.map((p, k) => `${k ? 'L' : 'M'}${p.x} ${p.y}`).join('')
const pct = (p: Pt) => ({ left: `${(p.x / MAP_W) * 100}%`, top: `${(p.y / MAP_H) * 100}%` })

let city: preact.JSX.Element[] | null = null

/** The printed city under the route: blocks and the river. Never changes, so built once. */
function cityLayer(): preact.JSX.Element[] {
  if (city) return city
  const out: preact.JSX.Element[] = []
  // River first, so blocks that would sit in the water are simply skipped.
  for (let y = 0; y < MAP_H; y += 2) {
    const x = Math.round(riverX(y))
    out.push(<rect key={`b${y}`} class="m-bank" x={x - 8} y={y} width={16} height={2} />)
    out.push(<rect key={`r${y}`} class="m-water" x={x - 5} y={y} width={10} height={2} />)
    if (y % 14 === 0) out.push(<rect key={`h${y}`} class="m-ripple" x={x - 2 + ((y / 14) % 3)} y={y} width={3} height={1} />)
  }
  for (let by = 0; by < MAP_H; by += BLOCK) {
    for (let bx = 0; bx < MAP_W; bx += BLOCK) {
      const nearRiver = Math.min(riverX(by), riverX(by + BLOCK / 2), riverX(by + BLOCK)) - 8
      if (bx + BLOCK - 2 > nearRiver) continue
      const tone = ((bx / BLOCK) * 3 + (by / BLOCK) * 2) % 7 === 0 ? 'm-park' : 'm-block'
      out.push(<rect key={`k${bx},${by}`} class={tone} x={bx + 3} y={by + 3} width={BLOCK - 6} height={BLOCK - 6} />)
    }
  }
  // Fold creases: the map has been folded into thirds and opened again.
  out.push(<rect key="f1" class="m-fold" x={33} y={0} width={0.6} height={MAP_H} />)
  out.push(<rect key="f2" class="m-fold" x={66} y={0} width={0.6} height={MAP_H} />)
  out.push(<rect key="f3" class="m-fold" x={0} y={80} width={MAP_W} height={0.6} />)
  city = out
  return out
}

/** Cash saved toward a lease. */
function Progress({ lease }: { lease: number }) {
  const s = controller().state
  const left = D(lease).sub(s.cash)
  return (
    <>
      <span class="meter map-meter" aria-hidden="true">
        <i style={{ width: `${Math.min(1, s.cash.div(lease).toNumber()) * 100}%` }} />
      </span>
      <p>
        {t('earnLeft')} <b class="map-cash">{formatCash(left)}</b> {t('earnLeftTail')}
      </p>
    </>
  )
}

/** Map of every location along the cart's route; picking the next one moves the shop there. */
export function LocationMap() {
  void version.value
  const s = controller().state
  const cur = s.locationIndex
  const open = mapOpen.value
  const { item: shown, leaving } = usePresence(open ? true : null)
  const [picked, setPicked] = useState<number | null>(null)
  const [drive, setDrive] = useState<{ leg: number; t: number } | null>(null)
  const [opened, setOpened] = useState<number | null>(null)
  const raf = useRef(0)

  useEffect(() => {
    if (!open) return
    setPicked(null)
    setOpened(null)
  }, [open])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const driving = drive !== null
  const close = () => {
    if (!driving) mapOpen.value = false
  }
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!shown) return null

  const sel = picked ?? opened ?? Math.min(cur + 1, LAST)
  const ready = canPrestige(s)

  const arrive = () => {
    if (actCue('prestige', (x) => prestige(x, Date.now()))) {
      void controller().save()
      onPrestige.value?.()
      setOpened(cur + 1)
      setPicked(null)
    }
    setDrive(null)
  }
  const move = () => {
    if (!ready || driving) return
    const leg = cur
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return arrive()
    const start = performance.now()
    const step = (now: number) => {
      const f = Math.min(1, (now - start) / DRIVE_MS)
      // Ease in and out: pull away slowly, park slowly.
      setDrive({ leg, t: f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2 })
      if (f < 1) raf.current = requestAnimationFrame(step)
      else arrive()
    }
    raf.current = requestAnimationFrame(step)
  }

  const truck = drive ? pointAlong(legPoints(drive.leg), drive.t) : { ...nodeAt(cur), dir: 1 as const }
  // Parked, the truck pulls over on the side of the landmark away from the river.
  const park = drive ? '' : nodeAt(cur).x > MAP_W / 3 ? ' park-left' : ' park-right'
  const loc = LOCATIONS[sel]
  const st = stateOf(sel, cur)

  return (
    <div class={`modal-backdrop map-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <section class="panel map-sheet" role="dialog" aria-modal="true" aria-labelledby="map-title">
        <h2 id="map-title" class="panel-title">
          <PixelIcon sprite={ICON.truck} scale={2} />
          {t('mapTitle')}
          <button class="close" aria-label={t('close')} disabled={driving} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>

        <div class="map-table">
          <div class="map-paper">
            <svg class="map-city" viewBox={`0 0 ${MAP_W} ${MAP_H}`} preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">
              <rect class="m-paper" width={MAP_W} height={MAP_H} />
              {cityLayer()}
              {LOCATIONS.slice(0, -1).map((_, i) => (
                <path key={`road${i}`} class="m-road" d={pathOf(legPoints(i))} />
              ))}
              {LOCATIONS.slice(0, -1).map((_, i) => (
                <path key={`leg${i}`} class={i < cur ? 'm-leg done' : 'm-leg'} d={pathOf(legPoints(i))} />
              ))}
            </svg>

            {LOCATIONS.map((l, i) => {
              const ns = stateOf(i, cur)
              return (
                <button
                  key={l.id}
                  class={`lm ${ns}${i === sel ? ' sel' : ''}${ns === 'next' && ready ? ' ready' : ''}`}
                  style={pct(nodeAt(i))}
                  aria-pressed={i === sel}
                  aria-label={`${l.nameTh} ${l.nameEn}`}
                  disabled={driving}
                  onClick={() => setPicked(i)}
                >
                  <span class="lm-art">
                    <PixelIcon sprite={LANDMARK[l.id]} scale={3} />
                    {ns === 'locked' && (
                      <span class="lm-badge">
                        <PixelIcon sprite={LOCK} scale={2} />
                      </span>
                    )}
                    {ns === 'past' && (
                      <span class="lm-badge">
                        <PixelIcon sprite={CHECK} scale={2} />
                      </span>
                    )}
                  </span>
                  <span class="lm-name">
                    {l.nameTh}
                    {(ns === 'next' || ns === 'locked') && <small class="lm-price">{formatCash(D(l.leaseCost))}</small>}
                  </span>
                </button>
              )
            })}

            {opened !== null && (
              <span class="map-stamp" style={pct(nodeAt(opened))} aria-hidden="true">
                {t('newShop')}
              </span>
            )}

            <span class={`map-truck${park}${truck.dir < 0 ? ' flip' : ''}${driving ? ' moving' : ''}`} style={pct(truck)} aria-hidden="true">
              <PixelIcon sprite={ICON.truck} scale={3} />
            </span>
          </div>
        </div>

        <div key={driving ? 'drive' : sel} class={`map-card ${st}`} aria-live="polite">
          <div class="map-card-head">
            <span class="map-card-name">
              <b>{loc.nameTh}</b>
              <small>{loc.nameEn}</small>
            </span>
            <span class="map-mult">
              {t('income')} <b>×{loc.profitMultiplier}</b>
            </span>
          </div>

          <ul class="map-menu" aria-label={t('menu')}>
            {Object.values(MENUS[loc.id]).map((d) => (
              <li key={d.id} title={d.nameTh}>
                <PixelIcon sprite={DISH[d.id]} scale={2} />
              </li>
            ))}
          </ul>

          {driving && <p>{t('onTheWay')}</p>}

          {!driving && st === 'past' && <p>{t('visited')}</p>}

          {!driving && st === 'here' && opened === sel && (
            <div class="actions">
              <button class="btn go wide" onClick={close}>
                <span class="btn-verb">
                  {t('startSelling')} {loc.nameTh}
                </span>
              </button>
            </div>
          )}

          {!driving && st === 'here' && opened !== sel && (
            <>
              <p class="map-here">{t('hereNow')}</p>
              {sel === LAST ? (
                <p>{t('lastStop')}</p>
              ) : ready ? (
                <p>{t('readyHint')}</p>
              ) : (
                <>
                  <Progress lease={LOCATIONS[sel + 1].leaseCost} />
                  <p class="map-note">{t('spendHint')}</p>
                </>
              )}
            </>
          )}

          {!driving && st === 'next' && (
            <>
              {ready ? (
                <>
                  <p>{t('prestigeBody')}</p>
                  <p class="map-stars">
                    {t('starsGain')} <PixelIcon sprite={STAR} scale={2} /> <b>+{prestigeStarsFor(s)}</b>
                  </p>
                </>
              ) : (
                <Progress lease={loc.leaseCost} />
              )}
              <div class="actions">
                <button class="btn go wide" disabled={!ready} onClick={move}>
                  <span class="btn-verb">
                    {t('prestigeTitle')} {loc.nameTh}
                  </span>
                  <span class="btn-price">
                    {t('lease')} {formatCash(D(loc.leaseCost))}
                  </span>
                </button>
              </div>
            </>
          )}

          {!driving && st === 'locked' && (
            <p>
              {t('lease')} <b class="map-cash">{formatCash(D(loc.leaseCost))}</b>
              <br />
              {t('lockedPre')} {LOCATIONS[sel - 1].nameTh} {t('lockedPost')}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}
