/** Dev-only character preview page (sprites.html). Canvas 2D, no Pixi. */
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jersey-10/400.css'
import './sprites.css'
import {
  ANIM_FPS,
  ANIMS,
  type Anim,
  CHAR_H,
  CHAR_SCALE,
  CHAR_W,
  CHILD_FPS,
  CHILD_H,
  CHILD_OUTFITS,
  childFrame,
  childFrameCount,
  CUSTOMER_OUTFITS,
  customerFrame,
  EMOTE_BUBBLE,
  type Emote,
  EMOTES,
  fidgetSec,
  frameCount,
  type Hair,
  jumpRows,
  HAIRS,
  MOODS,
  type Mood,
  VENDOR_ANIMS,
  VENDOR_COUNTER_ROW,
  VENDOR_FPS,
  VENDOR_FRAMES,
  VENDOR_H,
  VENDOR_W,
  type VendorAnim,
  vendorFrame,
  VIEWS,
  type View,
} from '../art/characters'
import { DISH, hex, ICON, type Palette, type Sprite, spriteRuns } from '../art/pixels'
import * as FARM from '../art/farm'
import { LOCATIONS, MENUS } from '../core/data'
import { DECOR } from '../art/decor'
import { ARCHETYPES } from '../core/customers'
import { ANGRY_SEC, archetypeLook, BORED_SEC, IDLE_STYLES, queueFeeling } from '../render/customerLook'
import { decorPieces, type DecorTiers } from '../render/decor'
import { CART_H, frame, FRONT_STRIP } from '../render/layout'
import { bakeLightmap } from '../render/lightmap'
import { type LocationTheme, type Paint, stageOf, themeFor } from '../render/themes'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

function draw(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, scale: number, swap: Palette = {}): void {
  for (const r of spriteRuns(s, swap)) {
    ctx.fillStyle = hex(r.color)
    ctx.fillRect((x + r.x) * scale, (y + r.y) * scale, r.len * scale, scale)
  }
}

function canvas(w: number, h: number, scale: number, label: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w * scale
  c.height = h * scale
  c.className = 'px'
  c.setAttribute('aria-label', label)
  return c
}

// ---------- inspector ----------

const sel = { view: 'front' as View, anim: 'walk' as Anim, mood: 'neutral' as Mood, outfit: 0, hair: 'bowl' as Hair }
let paused = reduceMotion

function segmented<T extends string | number>(id: string, items: readonly T[], label: (t: T) => string, get: () => T, set: (t: T) => void): void {
  const root = document.getElementById(id)!
  const render = () => {
    root.replaceChildren(
      ...items.map((item) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label(item)
        b.setAttribute('aria-pressed', String(item === get()))
        b.onclick = () => {
          set(item)
          render()
          inspectClock = 0
          renderStrip()
        }
        return b
      }),
    )
  }
  render()
}

segmented('view', VIEWS, (v) => v, () => sel.view, (v) => (sel.view = v))
segmented('anim', ANIMS, (a) => a, () => sel.anim, (a) => (sel.anim = a))
segmented('mood', MOODS, (m) => m, () => sel.mood, (m) => (sel.mood = m))
segmented('hair', HAIRS, (h) => h, () => sel.hair, (h) => (sel.hair = h))
segmented('outfit', CUSTOMER_OUTFITS.map((_, i) => i), (i) => String(i + 1), () => sel.outfit, (i) => (sel.outfit = i))

const pause = document.getElementById('pause') as HTMLInputElement
pause.checked = paused
pause.onchange = () => (paused = pause.checked)

const big = document.getElementById('big') as HTMLCanvasElement
const bigCtx = big.getContext('2d')!
let inspectClock = 0
let shownFrame = -1

function currentFrame(): number {
  return Math.floor(inspectClock * ANIM_FPS[sel.anim]) % frameCount(sel.view, sel.anim)
}

function renderBig(): void {
  const f = currentFrame()
  bigCtx.clearRect(0, 0, big.width, big.height)
  bigCtx.fillStyle = 'rgba(58,36,32,.16)'
  bigCtx.fillRect(5 * 10, 31 * 10, 14 * 10, 1 * 10)
  draw(bigCtx, customerFrame({ ...sel, frame: f }), 0, 0, 10, CUSTOMER_OUTFITS[sel.outfit])
  if (f !== shownFrame) {
    shownFrame = f
    document.querySelectorAll('#strip canvas').forEach((c, i) => c.classList.toggle('on', i === f))
  }
}

function renderStrip(): void {
  const strip = document.getElementById('strip')!
  const n = frameCount(sel.view, sel.anim)
  strip.replaceChildren(
    ...Array.from({ length: n }, (_, frame) => {
      const c = canvas(CHAR_W, CHAR_H, 4, `Frame ${frame + 1} of ${n}`)
      draw(c.getContext('2d')!, customerFrame({ ...sel, frame }), 0, 0, 4, CUSTOMER_OUTFITS[sel.outfit])
      c.onclick = () => {
        paused = true
        pause.checked = true
        inspectClock = (frame + 0.5) / ANIM_FPS[sel.anim]
      }
      return c
    }),
  )
  shownFrame = -1
}
renderStrip()

// ---------- moods + emotes ----------

const HEAD_ROWS = 18

// Archetypes: a row of looks each, then their fidgets looping from behind.
{
  const root = document.getElementById('archetypes')!
  const SCALE = 3
  const VARIANTS = 4
  const players: (() => void)[] = []
  for (const a of ARCHETYPES) {
    const fig = document.createElement('figure')
    const looks = Array.from({ length: VARIANTS }, (_, i) => archetypeLook(a.id, Math.imul(i + 1, 2654435761) >>> 0))
    const cellW = CHAR_W + 12
    const c = canvas(cellW * VARIANTS, CHAR_H * 2 + 2, SCALE, `${a.nameEn}: ${VARIANTS} looks, front and back`)
    const ctx = c.getContext('2d')!
    looks.forEach((l, i) => {
      ;(['front', 'back'] as const).forEach((view, row) => {
        const y = row * (CHAR_H + 2)
        draw(ctx, customerFrame({ view, anim: 'idle', frame: 0, mood: 'neutral', hair: l.hair, gear: l.gear }), i * cellW, y, SCALE, CUSTOMER_OUTFITS[l.outfit])
        if (l.child)
          draw(ctx, childFrame({ view, anim: 'idle', frame: 0, mood: 'happy', hair: l.child.hair }), i * cellW + 16, y + CHAR_H - CHILD_H + 1, SCALE, CHILD_OUTFITS[l.child.outfit])
      })
    })
    // Live fidget loop for the first look.
    const live = canvas(CHAR_W + 12, CHAR_H + 4, SCALE, `${a.nameEn} fidgets`)
    const lctx = live.getContext('2d')!
    const l = looks[0]
    const pool = IDLE_STYLES[a.id].fidgets
    let t = 0
    let k = 0
    let last = performance.now()
    players.push(() => {
      const now = performance.now()
      t += (now - last) / 1000
      last = now
      const f = pool[k % pool.length]
      if (t >= fidgetSec(f)) {
        t = 0
        k++
      }
      const anim = pool[k % pool.length]
      const fr = Math.min(frameCount('back', anim) - 1, Math.floor(t * ANIM_FPS[anim]))
      lctx.clearRect(0, 0, live.width, live.height)
      draw(lctx, customerFrame({ view: 'back', anim, frame: fr, mood: 'neutral', hair: l.hair, gear: l.gear }), 0, 4 - jumpRows(anim, fr), SCALE, CUSTOMER_OUTFITS[l.outfit])
      if (l.child) {
        const ca = anim === 'peek' ? 'peek' : 'idle'
        const cf = Math.floor(now / 1000 * CHILD_FPS[ca]) % childFrameCount(ca)
        draw(lctx, childFrame({ view: 'back', anim: ca, frame: cf, mood: 'happy', hair: l.child.hair }), 16, 4 + CHAR_H - CHILD_H + 1, SCALE, CHILD_OUTFITS[l.child.outfit])
      }
    })
    const cap = document.createElement('figcaption')
    cap.textContent = `${a.nameTh} · ${a.nameEn} · ${pool.filter((f, i) => pool.indexOf(f) === i).join(', ')}`
    fig.append(c, live, cap)
    root.append(fig)
  }
  const loop = () => {
    for (const p of players) p()
    if (!reduceMotion) requestAnimationFrame(loop)
  }
  loop()
}

{
  const root = document.getElementById('moods')!
  for (const mood of MOODS) {
    const fig = document.createElement('figure')
    const c = canvas(CHAR_W * 2 + 4, HEAD_ROWS, 4, `${mood} face, front and side`)
    const ctx = c.getContext('2d')!
    // Heads only: the top rows of the front and right views.
    const crop = (s: Sprite): Sprite => ({ w: s.w, h: HEAD_ROWS, rows: s.rows.slice(0, HEAD_ROWS) })
    draw(ctx, crop(customerFrame({ view: 'front', anim: 'idle', frame: 0, mood })), 0, 0, 4, CUSTOMER_OUTFITS[0])
    draw(ctx, crop(customerFrame({ view: 'right', anim: 'idle', frame: 0, mood })), CHAR_W + 4, 0, 4, CUSTOMER_OUTFITS[0])
    const cap = document.createElement('figcaption')
    cap.textContent = mood
    fig.append(c, cap)
    root.append(fig)
  }
  const hairs = document.getElementById('hairs')!
  HAIRS.forEach((hair, i) => {
    const fig = document.createElement('figure')
    const c = canvas(CHAR_W * 3 + 8, HEAD_ROWS, 4, `${hair} hair, front, side and back`)
    const ctx = c.getContext('2d')!
    const crop = (s: Sprite): Sprite => ({ w: s.w, h: HEAD_ROWS, rows: s.rows.slice(0, HEAD_ROWS) })
    const look = CUSTOMER_OUTFITS[i % CUSTOMER_OUTFITS.length]
    ;(['front', 'right', 'back'] as const).forEach((view, j) =>
      draw(ctx, crop(customerFrame({ view, anim: 'idle', frame: 0, mood: 'neutral', hair })), j * (CHAR_W + 4), 0, 4, look),
    )
    const cap = document.createElement('figcaption')
    cap.textContent = hair
    fig.append(c, cap)
    hairs.append(fig)
  })
  const emotes = document.getElementById('emotes')!
  for (const [name, e] of Object.entries(EMOTES)) {
    const fig = document.createElement('figure')
    const c = canvas(EMOTE_BUBBLE.w, EMOTE_BUBBLE.h, 5, `${name} emote`)
    const ctx = c.getContext('2d')!
    if (e.bubble) draw(ctx, EMOTE_BUBBLE, 0, 0, 5)
    draw(ctx, e.icon, 2, 1, 5)
    const cap = document.createElement('figcaption')
    cap.textContent = name
    fig.append(c, cap)
    emotes.append(fig)
  }
}

// ---------- stage: the queue loop ----------

const STAGE_W = 160
const STAGE_H = 48
const SCALE = 4
const SPEEDUP = 4
const stage = document.getElementById('stage') as HTMLCanvasElement
stage.width = STAGE_W * SCALE
stage.height = STAGE_H * SCALE
const sctx = stage.getContext('2d')!

interface Beat {
  until: number
  view: View
  anim: Anim
  mood: Mood
  emote: Emote | null
  x: (t: number) => number
}

const SPOT = STAGE_W / 2
/** Real seconds per beat, then scaled by SPEEDUP while waiting. */
const WALK_IN = 1.4
const WAIT = (ANGRY_SEC + 8) / SPEEDUP
const READY = 1.2
const EAT = 1.2
const WALK_OUT = 1.6
const script: Beat[] = (() => {
  let t = 0
  const at = (d: number) => (t += d)
  return [
    { until: at(WALK_IN), view: 'right', anim: 'walk', mood: 'neutral', emote: null, x: (u) => -16 + (SPOT + 16) * Math.min(1, u / WALK_IN) },
    { until: at(WAIT), view: 'back', anim: 'wait', mood: 'neutral', emote: null, x: () => SPOT },
    { until: at(READY), view: 'back', anim: 'wait', mood: 'excited', emote: 'excl', x: () => SPOT },
    { until: at(EAT), view: 'front', anim: 'eat', mood: 'happy', emote: 'heart', x: () => SPOT },
    { until: at(WALK_OUT), view: 'right', anim: 'walk', mood: 'happy', emote: null, x: (u) => SPOT + (STAGE_W / 2 + 16) * (u / WALK_OUT) },
  ]
})()
const LOOP = script[script.length - 1].until
let stageClock = WALK_IN * 0.6

function renderStage(): void {
  const t = stageClock % LOOP
  let start = 0
  let beat = script[0]
  for (const b of script) {
    beat = b
    if (t < b.until) break
    start = b.until
  }
  const u = t - start
  let { mood, emote, view, anim } = beat
  let label = ''
  if (beat === script[1]) {
    const waited = u * SPEEDUP
    ;({ mood, emote } = queueFeeling(waited, false))
    // Glance sideways once a cycle so the face shows.
    if (u % 2.5 > 1.8) {
      view = 'left'
      anim = 'idle'
    }
    label = `waited ${Math.floor(waited)} s${waited >= ANGRY_SEC ? ' · annoyed' : waited >= BORED_SEC ? ' · bored' : ''}`
  }
  const x = Math.round(beat.x(u))

  sctx.fillStyle = '#e9c9a6'
  sctx.fillRect(0, 0, stage.width, stage.height)
  sctx.fillStyle = '#d6b08a'
  for (let gx = 0; gx < STAGE_W; gx += 16) sctx.fillRect(gx * SCALE, 0, SCALE, STAGE_H * SCALE)
  sctx.fillRect(0, (STAGE_H - 8) * SCALE, STAGE_W * SCALE, SCALE)
  sctx.fillStyle = 'rgba(58,36,32,.22)'
  sctx.fillRect((x - 7) * SCALE, (STAGE_H - 10) * SCALE, 14 * SCALE, 2 * SCALE)

  const fps = ANIM_FPS[anim]
  const frame = Math.floor(u * fps) % frameCount(view, anim)
  const top = STAGE_H - 10 - 31
  // Characters are drawn at half an art pixel: twice the position, half the scale.
  draw(sctx, customerFrame({ view, anim, frame, mood }), (x - 12) / CHAR_SCALE, top / CHAR_SCALE, SCALE * CHAR_SCALE, CUSTOMER_OUTFITS[0])
  if (emote) {
    const e = EMOTES[emote]
    const ey = top + 7 - (Math.floor(stageClock * 3) % 2)
    if (e.bubble) draw(sctx, EMOTE_BUBBLE, x + 7, ey - 10, SCALE)
    draw(sctx, e.icon, x + 9, ey - 9, SCALE)
  }
  sctx.fillStyle = '#3a2420'
  sctx.font = `${7 * SCALE}px "Jersey 10", monospace`
  sctx.fillText(label, 4 * SCALE, 9 * SCALE)
}

// ---------- vendor ----------

const VENDOR_WHEN: Record<VendorAnim, string> = {
  idle: 'Nothing to do and customers are queuing',
  walk: 'Moving to another station',
  cook: 'Standing at a station that is cooking',
  serve: 'Handing over a dish, 0.5 s',
  cheer: 'A new menu was just opened, 1.4 s',
  wave: 'No customers: calls out to passers-by every 6 s',
}
const VS = 6
const vendorCanvases = VENDOR_ANIMS.map((anim) => {
  const fig = document.createElement('figure')
  const c = canvas(VENDOR_W, VENDOR_H, VS, `Vendor ${anim} animation`)
  const cap = document.createElement('figcaption')
  cap.innerHTML = `${anim}<small>${VENDOR_WHEN[anim]}</small>`
  fig.append(c, cap)
  document.getElementById('vendor')!.append(fig)
  return { anim, ctx: c.getContext('2d')!, c }
})

function renderVendor(): void {
  for (const { anim, ctx, c } of vendorCanvases) {
    const frame = Math.floor(stageClock * VENDOR_FPS[anim]) % VENDOR_FRAMES
    const s = vendorFrame({ anim, frame })
    ctx.clearRect(0, 0, c.width, c.height)
    draw(ctx, { w: s.w, h: VENDOR_COUNTER_ROW, rows: s.rows.slice(0, VENDOR_COUNTER_ROW) }, 0, 0, VS)
    ctx.fillStyle = '#8a5230'
    ctx.fillRect(0, VENDOR_COUNTER_ROW * VS, c.width, (VENDOR_H - VENDOR_COUNTER_ROW) * VS)
    if (anim === 'cook' || anim === 'idle') {
      // Faint ghost of the hidden part, so the full pose can be checked.
      ctx.globalAlpha = 0.25
      draw(ctx, { w: s.w, h: VENDOR_H - VENDOR_COUNTER_ROW, rows: s.rows.slice(VENDOR_COUNTER_ROW) }, 0, VENDOR_COUNTER_ROW, VS)
      ctx.globalAlpha = 1
    }
  }
}

// ---------- menus ----------

for (const loc of LOCATIONS) {
  const row = document.createElement('div')
  row.className = 'menu-row'
  const name = document.createElement('h3')
  name.textContent = `${loc.nameTh} · ${loc.nameEn}`
  row.append(name)
  for (const d of Object.values(MENUS[loc.id])) {
    const fig = document.createElement('figure')
    const c = canvas(12, 12, 5, d.nameEn)
    draw(c.getContext('2d')!, DISH[d.id], 0, 0, 5)
    const cap = document.createElement('figcaption')
    cap.textContent = d.nameTh
    fig.append(c, cap)
    row.append(fig)
  }
  document.getElementById('menus')!.append(row)
}

// ---------- decor ----------

{
  const DS = 4
  const pieces = document.getElementById('decor-pieces')!
  for (const [name, s] of Object.entries(DECOR)) {
    const fig = document.createElement('figure')
    const c = canvas(s.w, s.h, DS, `${name} decor`)
    draw(c.getContext('2d')!, s, 0, 0, DS)
    const cap = document.createElement('figcaption')
    cap.textContent = `${name} · ${s.w}×${s.h}`
    fig.append(c, cap)
    pieces.append(fig)
  }

  // Same frame as the game on an iPhone 14, cropped to the cart's lower half and the decor strip in front of it.
  const f = frame(390, 844, 3)
  const W = Math.ceil(f.artW)
  const TOP = f.cartY + 36
  const H = CART_H + FRONT_STRIP - 36 + 6
  const TS = 3
  const NONE: DecorTiers = { seats: 0, promo: 0, tips: 0, shade: 0 }
  const NAMES: Record<keyof DecorTiers, string> = {
    seats: 'ม้านั่ง/โต๊ะพับ · seats',
    promo: 'ป้ายไฟ/ธง · promo',
    tips: 'ไฟประดับ + ศาล/ต้นไม้ · tips',
    shade: 'ร่ม + พัดลม · shade',
  }

  function scene(tiers: DecorTiers, label: string): HTMLCanvasElement {
    const c = canvas(W, H, TS, label)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#8f8a86'
    ctx.fillRect(0, 0, c.width, c.height)
    // Stand-in for the cart: counter, slots and skirt, cropped at the top.
    const cx = f.cartX
    const cy = f.cartY - TOP
    ctx.fillStyle = '#3a2420'
    ctx.fillRect((cx + 1) * TS, 0, 110 * TS, (cy + 90) * TS)
    ctx.fillStyle = '#c98a52'
    ctx.fillRect((cx + 2) * TS, 0, 108 * TS, (cy + 76) * TS)
    ctx.fillStyle = '#5e3420'
    for (let i = 0; i < 5; i++) ctx.fillRect((cx + 7 + i * 20) * TS, (cy + 55) * TS, 18 * TS, 18 * TS)
    ctx.fillStyle = '#d9473b'
    ctx.fillRect((cx + 2) * TS, (cy + 77) * TS, 108 * TS, 12 * TS)
    ctx.fillStyle = '#3a2420'
    ctx.fillRect((cx + 10) * TS, (cy + 90) * TS, 5 * TS, 10 * TS)
    ctx.fillRect((cx + 88) * TS, (cy + 82) * TS, 20 * TS, 20 * TS)
    for (const p of decorPieces(tiers, f)) {
      if (p.layer === 'street') draw(ctx, DECOR[p.sprite], p.x, p.y - TOP, TS)
    }
    return c
  }

  const tiersRoot = document.getElementById('decor-tiers')!
  const rows: [string, DecorTiers[]][] = [
    ...(Object.keys(NONE) as (keyof DecorTiers)[]).map((id): [string, DecorTiers[]] => [NAMES[id], [1, 2, 3].map((t) => ({ ...NONE, [id]: t }))]),
    ['ทุกชิ้น · all items', [1, 2, 3].map((t) => ({ seats: t, promo: t, tips: t, shade: t }))],
  ]
  for (const [name, list] of rows) {
    const row = document.createElement('div')
    row.className = 'menu-row'
    const h = document.createElement('h3')
    h.textContent = name
    row.append(h)
    list.forEach((tiers, i) => {
      const fig = document.createElement('figure')
      const cap = document.createElement('figcaption')
      cap.textContent = `Tier ${i + 1}`
      fig.append(scene(tiers, `${name} tier ${i + 1}`), cap)
      row.append(fig)
    })
    tiersRoot.append(row)
  }
}

// ---------- farm ----------

const GRASS = ['#8fc05a', '#84b550']

/** A sprite on a checkered grass patch with a pixel of margin, like the farm scene. */
function farmFig(s: Sprite, scale: number, caption: string): { fig: HTMLElement; ctx: CanvasRenderingContext2D } {
  const fig = document.createElement('figure')
  const c = canvas(s.w + 2, s.h + 2, scale, caption)
  const ctx = c.getContext('2d')!
  for (let y = 0; y < s.h + 2; y++) for (let x = 0; x < s.w + 2; x++) {
    ctx.fillStyle = GRASS[(Math.floor(x / 4) + Math.floor(y / 4)) % 2]
    ctx.fillRect(x * scale, y * scale, scale, scale)
  }
  draw(ctx, s, 1, 1, scale)
  const cap = document.createElement('figcaption')
  cap.textContent = caption
  fig.append(c, cap)
  return { fig, ctx }
}

/** Frames that loop on one canvas, for walk cycles and the harvest. */
const farmLoops: { ctx: CanvasRenderingContext2D; frames: readonly Sprite[]; fps: number; scale: number }[] = []

{
  const FS = 4
  const icons = document.getElementById('farm-icons')!
  for (const scale of [1, 2, 4]) {
    const row = document.createElement('div')
    row.className = 'menu-row'
    const h = document.createElement('h3')
    h.textContent = `${scale}×`
    row.append(h)
    for (const [id, s] of [...Object.entries(FARM.INGREDIENT), ['farm (hotbar)', ICON.farm] as const]) row.append(farmFig(s, scale, scale === 4 ? `${id} · ${s.w}×${s.h}` : id).fig)
    icons.append(row)
  }

  const STAGES = ['seed', 'sprout', 'growing', 'ripe']
  const crops = document.getElementById('farm-crops')!
  for (const [id, stages] of Object.entries(FARM.PLANT_STAGES)) {
    const row = document.createElement('div')
    row.className = 'menu-row'
    const h = document.createElement('h3')
    h.textContent = `${id} · ${stages[0].w}×${stages[0].h}`
    row.append(h)
    stages.forEach((s, i) => row.append(farmFig(s, FS, STAGES[i]).fig))
    crops.append(row)
  }
  {
    const row = document.createElement('div')
    row.className = 'menu-row'
    const h = document.createElement('h3')
    h.textContent = `flour harvest · ${FARM.HARVEST_FLOUR[0].w}×${FARM.HARVEST_FLOUR[0].h}`
    row.append(h)
    FARM.HARVEST_FLOUR.forEach((s, i) => row.append(farmFig(s, FS, `frame ${i + 1}`).fig))
    const loop = farmFig(FARM.HARVEST_FLOUR[0], FS, 'playing')
    farmLoops.push({ ctx: loop.ctx, frames: FARM.HARVEST_FLOUR, fps: 6, scale: FS })
    row.append(loop.fig)
    crops.append(row)
  }

  const animals = document.getElementById('farm-animals')!
  for (const id of Object.keys(FARM.ANIMAL) as (keyof typeof FARM.ANIMAL)[]) {
    const frames = [FARM.ANIMAL[id], FARM.ANIMAL_STEP[id]]
    animals.append(farmFig(frames[0], FS, `${id} · ${frames[0].w}×${frames[0].h}`).fig, farmFig(frames[1], FS, `${id} step`).fig)
    const loop = farmFig(frames[0], FS, `${id} walking`)
    farmLoops.push({ ctx: loop.ctx, frames, fps: 4, scale: FS })
    animals.append(loop.fig)
  }

  const objects = document.getElementById('farm-objects')!
  const named: [string, Sprite][] = [
    ['tree', FARM.TREE],
    ['tree fruit', FARM.TREE_FRUIT],
    ['barn', FARM.BARN],
    ['compost', FARM.COMPOST],
    ['price sign', FARM.PRICE_SIGN],
    ['hire sign', FARM.HIRE_SIGN],
    ['farmhand', FARM.FARMHAND],
    ['plot hole', FARM.PLOT_HOLE],
  ]
  for (const [name, s] of named) objects.append(farmFig(s, FS, `${name} · ${s.w}×${s.h}`).fig)
}

let farmClock = 0

function renderFarmLoops(): void {
  for (const l of farmLoops) {
    const s = l.frames[Math.floor(farmClock * l.fps) % l.frames.length]
    const w = l.ctx.canvas.width / l.scale
    const h = l.ctx.canvas.height / l.scale
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      l.ctx.fillStyle = GRASS[(Math.floor(x / 4) + Math.floor(y / 4)) % 2]
      l.ctx.fillRect(x * l.scale, y * l.scale, l.scale, l.scale)
    }
    draw(l.ctx, s, 1, 1, l.scale)
  }
}

// ---------- locations ----------

{
  // Same frame as the game on an iPhone 14, whole screen, every decor item at tier 3.
  const f = frame(390, 844, 3)
  const st = stageOf(f)
  const LS = 2
  const MAX: DecorTiers = { seats: 3, promo: 3, tips: 3, shade: 3 }

  function scene(theme: LocationTheme, night: boolean, label: string): HTMLCanvasElement {
    const c = canvas(st.W, st.H, LS, label)
    const ctx = c.getContext('2d')!
    const paint = (ox: number, oy: number): Paint => (x, y, w, h, color, alpha = 1) => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = hex(color)
      ctx.fillRect((ox + x) * LS, (oy + y) * LS, w * LS, h * LS)
      ctx.globalAlpha = 1
    }
    theme.drawBackdrop(paint(0, 0), st)
    theme.drawShop(paint(f.cartX, f.cartY))
    for (const p of decorPieces(MAX, f)) {
      if (p.layer === 'cart') draw(ctx, DECOR[p.sprite], f.cartX + p.x, f.cartY + p.y, LS)
      else draw(ctx, DECOR[p.sprite], p.x, p.y, LS)
    }
    if (night) {
      const map = document.createElement('canvas')
      map.width = st.W
      map.height = st.H
      map.getContext('2d')!.putImageData(new ImageData(bakeLightmap(st.W, st.H, theme.lights(st)), st.W, st.H), 0, 0)
      ctx.imageSmoothingEnabled = false
      ctx.globalAlpha = 1 - theme.indoor
      ctx.drawImage(map, 0, 0, c.width, c.height)
      ctx.globalAlpha = 1
      theme.drawNight?.(paint(0, 0), st)
      for (const g of theme.glowSpots) paint(f.cartX, f.cartY)(g.x, g.y - 1, 1, 2, theme.bulbColor)
    }
    return c
  }

  const root = document.getElementById('locations')!
  LOCATIONS.forEach((loc, i) => {
    const theme = themeFor(i)
    const row = document.createElement('div')
    row.className = 'menu-row'
    const h = document.createElement('h3')
    h.textContent = `${loc.nameTh} · ${loc.nameEn}`
    row.append(h)
    for (const night of [false, true]) {
      const fig = document.createElement('figure')
      const cap = document.createElement('figcaption')
      cap.textContent = night ? 'กลางคืน' : 'กลางวัน'
      fig.append(scene(theme, night, `${loc.nameEn}, ${night ? 'night' : 'day'}`), cap)
      row.append(fig)
    }
    root.append(row)
  })
}

// ---------- loop ----------

let last = performance.now()
function tick(now: number): void {
  // The first rAF timestamp can precede `last`; a negative step would pick frame -1.
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (!paused) {
    inspectClock += dt
    stageClock += dt
    farmClock += dt
  }
  renderBig()
  renderStage()
  renderVendor()
  renderFarmLoops()
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
