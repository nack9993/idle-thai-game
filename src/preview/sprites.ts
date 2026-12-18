/** Dev-only sprite preview page (sprites.html): only the art the game draws today. Canvas 2D, no Pixi. */
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jersey-10/400.css'
import './sprites.css'
import {
  type Anim,
  EMOTE_BUBBLE,
  EMOTE_DRAW,
  type Emote,
  EMOTES,
  type Mood,
  VENDOR_ANIMS,
  VENDOR_FPS,
  VENDOR_FRAMES,
  type VendorAnim,
  vendorFrame,
  VIEWS,
  type View,
} from '../art/characters'
import { DISH, hex, type Palette, type Sprite, spriteRuns } from '../art/pixels'
import * as FARM from '../art/farm'
import { GRASS_TILES } from '../art/grassTiles'
import { PEN_DECOR } from '../art/penDecor'
import { PEN_KIT } from '../art/penKit'
import { SHEET_CUSTOMERS, SHEET_IDS, SHEET_IDLE_FRAME, SHEET_WALK_FPS, type SheetId, sheetFrameIndex, sheetSprite } from '../art/sheetCustomers'
import { DECOR } from '../art/decor'
import { auntie } from '../art/sheets/auntie'
import { cookGirl } from '../art/sheets/cookGirl'
import { rim } from '../art/sheets/rim'
import { ARCHETYPES } from '../core/customers'
import { LOCATIONS, MENUS } from '../core/data'
import type { BoostId } from '../core/types'
import { ANGRY_SEC, ARCHETYPE_SHEETS, BORED_SEC, queueFeeling } from '../render/customerLook'
import { decorPieces, type DecorTiers } from '../render/decor'
import { CART_H, frame, FRONT_STRIP } from '../render/layout'
import { bakeLightmap } from '../render/lightmap'
import { penKitRuns, penLookOf } from '../render/penKitPaint'
import { type LocationTheme, type Paint, stageOf, themeFor } from '../render/themes'
import { visitorLook } from '../render/visitorLook'

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

// ---------- helpers ----------

/** Draws a sprite with its top-left at (x, y) in art pixels. */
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

function figure(c: HTMLCanvasElement, caption: string, note?: string): HTMLElement {
  const fig = document.createElement('figure')
  const cap = document.createElement('figcaption')
  cap.textContent = caption
  if (note) {
    const small = document.createElement('small')
    small.textContent = note
    cap.append(small)
  }
  fig.append(c, cap)
  return fig
}

/** A labelled row of figures inside a `.menus` list. */
function labelledRow(root: HTMLElement, label: string): HTMLElement {
  const row = document.createElement('div')
  row.className = 'menu-row'
  const h = document.createElement('h4')
  h.textContent = label
  row.append(h)
  root.append(row)
  return row
}

const $ = (id: string) => document.getElementById(id)!

/** Everything animated on the page registers here and is drawn from one clock. */
const animations: ((clock: number) => void)[] = []

// ---------- customers: the queue loop ----------

const STAGE_W = 200
const STAGE_H = 64
const SS = 4
const SPEEDUP = 4
const FEET = STAGE_H - 8
const SPOT = STAGE_W / 2

interface Beat {
  until: number
  view: View
  anim: Anim
  mood: Mood
  emote: Emote | null
  x: (t: number) => number
}

const WALK_IN = 1.6
const WAIT = (ANGRY_SEC + 8) / SPEEDUP
const READY = 1.2
const EAT = 1.4
const WALK_OUT = 1.8
const script: Beat[] = (() => {
  let t = 0
  const at = (d: number) => (t += d)
  return [
    { until: at(WALK_IN), view: 'right', anim: 'walk', mood: 'neutral', emote: null, x: (u) => -24 + (SPOT + 24) * Math.min(1, u / WALK_IN) },
    { until: at(WAIT), view: 'back', anim: 'wait', mood: 'neutral', emote: null, x: () => SPOT },
    { until: at(READY), view: 'back', anim: 'wait', mood: 'excited', emote: 'excl', x: () => SPOT },
    { until: at(EAT), view: 'front', anim: 'eat', mood: 'happy', emote: 'heart', x: () => SPOT },
    { until: at(WALK_OUT), view: 'right', anim: 'walk', mood: 'happy', emote: null, x: (u) => SPOT + (STAGE_W / 2 + 24) * (u / WALK_OUT) },
  ]
})()
const LOOP = script[script.length - 1].until

{
  const stage = $('stage') as HTMLCanvasElement
  stage.width = STAGE_W * SS
  stage.height = STAGE_H * SS
  const ctx = stage.getContext('2d')!
  const es = SS * EMOTE_DRAW

  animations.push((clock) => {
    const id = SHEET_IDS[Math.floor(clock / LOOP) % SHEET_IDS.length]
    const ch = SHEET_CUSTOMERS[id]
    const t = clock % LOOP
    let start = 0
    let beat = script[0]
    for (const b of script) {
      beat = b
      if (t < b.until) break
      start = b.until
    }
    const u = t - start
    let { emote, view, anim } = beat
    let waitLabel = ''
    if (beat === script[1]) {
      const waited = u * SPEEDUP
      ;({ emote } = queueFeeling(waited, false))
      // Glance sideways once a cycle so the face shows.
      if (u % 2.5 > 1.8) {
        view = 'left'
        anim = 'idle'
      }
      waitLabel = ` · waited ${Math.floor(waited)} s${waited >= ANGRY_SEC ? ', annoyed' : waited >= BORED_SEC ? ', bored' : ''}`
    }
    const x = Math.round(beat.x(u))

    // Sidewalk tiles and the kerb.
    ctx.fillStyle = '#e9c9a6'
    ctx.fillRect(0, 0, stage.width, stage.height)
    ctx.fillStyle = '#d6b08a'
    for (let gx = 0; gx < STAGE_W; gx += 16) ctx.fillRect(gx * SS, 0, SS, STAGE_H * SS)
    ctx.fillRect(0, (STAGE_H - 4) * SS, STAGE_W * SS, SS)
    ctx.fillStyle = 'rgba(58,36,32,.22)'
    ctx.fillRect((x - 7) * SS, (FEET - 1) * SS, 14 * SS, 2 * SS)

    const sf = sheetFrameIndex(id, view, anim, u)
    draw(ctx, sheetSprite(id, view, sf), x - ch.cell / 2, FEET - ch.footRow, SS, ch.palette)
    if (emote) {
      // Same spot as in game: (-8, -33) from the feet, drawn at EMOTE_DRAW.
      const bob = Math.floor(clock * 3) % 2
      const ox = (x - 8) * SS
      const oy = (FEET - 33 - bob) * SS
      ctx.save()
      ctx.translate(ox, oy)
      if (EMOTES[emote].bubble) draw(ctx, EMOTE_BUBBLE, 0, 0, es)
      draw(ctx, EMOTES[emote].icon, 0, 0, es)
      ctx.restore()
    }
    ctx.fillStyle = '#3a2420'
    ctx.font = `${6 * SS}px "Jersey 10", monospace`
    ctx.fillText(`${id}${waitLabel}`, 4 * SS, 8 * SS)
  })
}

// ---------- customers: sheet roster ----------

{
  const SCALE = 2
  const root = $('sheets')
  const archetypesOf = (id: SheetId) =>
    ARCHETYPES.filter((a) => ARCHETYPE_SHEETS[a.id]?.ids.includes(id)).map((a) => a.nameTh)

  for (const id of SHEET_IDS) {
    const ch = SHEET_CUSTOMERS[id]
    const card = document.createElement('figure')
    card.className = 'sheet-card'
    const rows = ch.idle ? 2 : 1
    const c = canvas(ch.cell * VIEWS.length, ch.cell * rows, SCALE, `${id}: walk in four views${ch.idle ? ' and standing pose' : ''}`)
    const ctx = c.getContext('2d')!
    animations.push((clock) => {
      ctx.clearRect(0, 0, c.width, c.height)
      VIEWS.forEach((view, i) => {
        const f = Math.floor(clock * SHEET_WALK_FPS) % ch.walk[view].length
        draw(ctx, sheetSprite(id, view, f), i * ch.cell, 0, SCALE, ch.palette)
        if (ch.idle) draw(ctx, sheetSprite(id, view, SHEET_IDLE_FRAME), i * ch.cell, ch.cell, SCALE, ch.palette)
      })
    })
    const cap = document.createElement('figcaption')
    const name = document.createElement('b')
    name.textContent = id
    const meta = document.createElement('small')
    meta.textContent = `${ch.cell}×${ch.cell} · ${archetypesOf(id).join(', ') || 'not used'}${ch.idle ? '' : ' · no standing pose'}`
    cap.append(name, meta)
    card.append(c, cap)
    root.append(card)
  }
}

// ---------- customers: visitors ----------

{
  const SCALE = 3
  const NAMES: Record<BoostId, string> = { income: 'reviewer · income', rush: 'guide · rush', speed: 'auntie · speed', cash: 'rider · cash' }
  const root = $('visitors')
  for (const boost of Object.keys(NAMES) as BoostId[]) {
    const look = visitorLook(boost)
    const ch = SHEET_CUSTOMERS[look.sheet]
    const c = canvas(ch.cell * 2, ch.cell, SCALE, `${NAMES[boost]} visitor, standing and walking`)
    const ctx = c.getContext('2d')!
    animations.push((clock) => {
      ctx.clearRect(0, 0, c.width, c.height)
      // Standing at the cart, then walking off; the prop is part of the sheet.
      draw(ctx, sheetSprite(look.sheet, 'front', sheetFrameIndex(look.sheet, 'front', 'idle', clock)), 0, 0, SCALE, ch.palette)
      draw(ctx, sheetSprite(look.sheet, 'right', sheetFrameIndex(look.sheet, 'right', 'walk', clock)), ch.cell, 0, SCALE, ch.palette)
    })
    root.append(figure(c, NAMES[boost], `${look.sheet} · ${ch.cell}×${ch.cell}`))
  }
}

// ---------- vendor ----------

{
  const VS = 4
  const WHEN: Record<VendorAnim, string> = {
    idle: 'Nothing to do, customers queuing',
    walk: 'Moving to another station',
    cook: 'At a station that is cooking',
    serve: 'Handing over a dish, 0.5 s',
    cheer: 'A new menu just opened, 1.4 s',
    wave: 'No customers: calls out every 6 s',
  }
  const root = $('vendors')
  for (const [who, label, sheet] of [['vendor', 'เสก · Sek', rim], ['auntie', 'ป้า · auntie', auntie], ['cook', 'แม่ครัว · cook', cookGirl]] as const) {
    const row = labelledRow(root, label)
    for (const anim of VENDOR_ANIMS) {
      const s0 = vendorFrame({ anim, frame: 0, who })
      const c = canvas(s0.w, s0.h, VS, `${label} ${anim} animation`)
      const ctx = c.getContext('2d')!
      const cut = sheet.counterRow
      animations.push((clock) => {
        const s = vendorFrame({ anim, frame: Math.floor(clock * VENDOR_FPS[anim]) % VENDOR_FRAMES, who })
        ctx.clearRect(0, 0, c.width, c.height)
        draw(ctx, { ...s, h: cut, rows: s.rows.slice(0, cut) }, 0, 0, VS)
        ctx.fillStyle = '#8a5230'
        ctx.fillRect(0, cut * VS, c.width, (s.h - cut) * VS)
        if (anim === 'cook' || anim === 'idle') {
          // Faint ghost of the hidden part, so the full pose can be checked.
          ctx.globalAlpha = 0.25
          draw(ctx, { ...s, h: s.h - cut, rows: s.rows.slice(cut) }, 0, cut, VS)
          ctx.globalAlpha = 1
        }
      })
      row.append(figure(c, anim, WHEN[anim]))
    }
  }
}

// ---------- emotes ----------

{
  const ES = 4
  const root = $('emote-list')
  for (const [name, e] of Object.entries(EMOTES)) {
    const c = canvas(EMOTE_BUBBLE.w, EMOTE_BUBBLE.h, ES, `${name} emote`)
    const ctx = c.getContext('2d')!
    if (e.bubble) draw(ctx, EMOTE_BUBBLE, 0, 0, ES)
    draw(ctx, e.icon, 0, 0, ES)
    root.append(figure(c, name, e.bubble ? undefined : 'no bubble'))
  }
}

// ---------- menus ----------

for (const loc of LOCATIONS) {
  const row = labelledRow($('menu-list'), `${loc.nameTh} · ${loc.nameEn}`)
  for (const d of Object.values(MENUS[loc.id])) {
    const s = DISH[d.id]
    const c = canvas(s.w, s.h, 3, d.nameEn)
    draw(c.getContext('2d')!, s, 0, 0, 3)
    row.append(figure(c, d.nameTh))
  }
}

// ---------- decor ----------

{
  const DS = 4
  const pieces = $('decor-pieces')
  for (const [name, s] of Object.entries(DECOR)) {
    const c = canvas(s.w, s.h, DS, `${name} decor`)
    draw(c.getContext('2d')!, s, 0, 0, DS)
    pieces.append(figure(c, name, `${s.w}×${s.h}`))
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

  const rows: [string, DecorTiers[]][] = [
    ...(Object.keys(NONE) as (keyof DecorTiers)[]).map((id): [string, DecorTiers[]] => [NAMES[id], [1, 2, 3].map((t) => ({ ...NONE, [id]: t }))]),
    ['ทุกชิ้น · all items', [1, 2, 3].map((t) => ({ seats: t, promo: t, tips: t, shade: t }))],
  ]
  for (const [name, list] of rows) {
    const row = labelledRow($('decor-tiers'), name)
    list.forEach((tiers, i) => row.append(figure(scene(tiers, `${name} tier ${i + 1}`), `Tier ${i + 1}`)))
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

  LOCATIONS.forEach((loc, i) => {
    const theme = themeFor(i)
    const row = labelledRow($('location-list'), `${loc.nameTh} · ${loc.nameEn}`)
    for (const night of [false, true]) row.append(figure(scene(theme, night, `${loc.nameEn}, ${night ? 'night' : 'day'}`), night ? 'กลางคืน' : 'กลางวัน'))
  })
}

// ---------- farm ----------

const GRASS = ['#8fc05a', '#84b550']

function grass(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      ctx.fillStyle = GRASS[(Math.floor(x / 4) + Math.floor(y / 4)) % 2]
      ctx.fillRect(x * scale, y * scale, scale, scale)
    }
}

/** A sprite on a checkered grass patch with a pixel of margin, like the farm scene. */
function onGrass(s: Sprite, scale: number, label: string): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = canvas(s.w + 2, s.h + 2, scale, label)
  const ctx = c.getContext('2d')!
  grass(ctx, s.w + 2, s.h + 2, scale)
  draw(ctx, s, 1, 1, scale)
  return { c, ctx }
}

{
  const FS = 4

  for (const scale of [1, 2]) {
    const row = labelledRow($('farm-icons'), `${scale}×`)
    for (const [id, s] of Object.entries(FARM.INGREDIENT)) row.append(figure(onGrass(s, scale, id).c, id, scale === 2 ? `${s.w}×${s.h}` : undefined))
  }

  const STAGES = ['seed', 'sprout', 'growing', 'ripe']
  for (const [id, stages] of Object.entries(FARM.PLANT_STAGES)) {
    const row = labelledRow($('farm-crops'), `${id} · ${stages[0].w}×${stages[0].h}`)
    stages.forEach((s, i) => row.append(figure(onGrass(s, FS, `${id} ${STAGES[i]}`).c, STAGES[i])))
  }

  const animals = $('farm-animals')
  for (const id of Object.keys(FARM.ANIMAL) as (keyof typeof FARM.ANIMAL)[]) {
    const frames = [FARM.ANIMAL[id], FARM.ANIMAL_STEP[id]]
    const group = document.createElement('div')
    group.className = 'group'
    group.append(
      figure(onGrass(frames[0], FS, `${id} frame 1`).c, id, `${frames[0].w}×${frames[0].h}`),
      figure(onGrass(frames[1], FS, `${id} step`).c, 'step'),
    )
    const live = onGrass(frames[0], FS, `${id} walking`)
    animations.push((clock) => {
      const s = frames[Math.floor(clock * 4) % frames.length]
      grass(live.ctx, s.w + 2, s.h + 2, FS)
      draw(live.ctx, s, 1, 1, FS)
    })
    group.append(figure(live.c, 'walking'))
    animals.append(group)
  }

  // Pen sizes the farm uses: two pens and three pens on a phone, one wide pen on desktop.
  const PEN_SIZES: [number, number, string][] = [
    [75, 48, 'phone, 2 pens'],
    [49, 48, 'phone, 3 pens'],
    [248, 38, 'desktop'],
  ]
  const PS = 3
  for (const [id, decor] of Object.entries(PEN_DECOR)) {
    const look = penLookOf(PEN_KIT.crab!, decor, GRASS_TILES[0])
    const row = labelledRow($('farm-pens'), id)
    for (const [w, h, label] of PEN_SIZES) {
      const c = canvas(w, h, PS, `${id} pen, ${label}`)
      const ctx = c.getContext('2d')!
      for (const r of penKitRuns(look, w, h, id.length * 31)) {
        ctx.fillStyle = hex(r.color)
        ctx.fillRect(r.x * PS, r.y * PS, r.len * PS, PS)
      }
      row.append(figure(c, label, `${w}×${h}`))
    }
  }

  const objects: [string, Sprite][] = [
    ['tree', FARM.TREE],
    ['tree fruit', FARM.TREE_FRUIT],
    ['barn', FARM.BARN],
    ['compost', FARM.COMPOST],
    ['price sign', FARM.PRICE_SIGN],
    ['hire sign', FARM.HIRE_SIGN],
    ['farmhand', FARM.FARMHAND],
  ]
  for (const [name, s] of objects) $('farm-objects').append(figure(onGrass(s, FS, name).c, name, `${s.w}×${s.h}`))
}

// ---------- one clock ----------

const pause = $('pause') as HTMLButtonElement
let paused = reduceMotion
const showPause = () => {
  pause.setAttribute('aria-pressed', String(paused))
  pause.textContent = paused ? 'Play' : 'Pause'
}
showPause()
pause.onclick = () => {
  paused = !paused
  showPause()
}

let clock = WALK_IN * 0.6
let last = performance.now()
function tick(now: number): void {
  // The first rAF timestamp can precede `last`; a negative step would pick frame -1.
  const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
  last = now
  if (!paused) clock += dt
  for (const a of animations) a(clock)
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
