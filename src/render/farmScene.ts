import { Application, Container, Graphics, Sprite as PixiSprite, Rectangle, Text, Texture } from 'pixi.js'
import { ANIMAL, ANIMAL_STEP, BARN, COMPOST, FARMHAND, HIRE_SIGN, INGREDIENT, PLANT_STAGES, plantStage, PRICE_SIGN, TREE, TREE_FRUIT } from '../art/farm'
import { GRASS_TILES } from '../art/grassTiles'
import { PEN_KIT } from '../art/penKit'
import { hex, spriteRuns, type Sprite } from '../art/pixels'
import { ANIMAL_IDS, CROPS, MAX_PLOTS, pensFor } from '../core/data'
import { darkness, hourOfDay } from '../core/daytime'
import type { Decimal } from '../core/decimal'
import { isPlotStuck, isRipe, penProgress, penReady, plotCost, plotProgress } from '../core/farm'
import type { AnimalId, GameEvent, GameState } from '../core/types'
import { CashText } from './cashText'
import { CRITTER, type Critter, critterPecks, critterPos, critterSpeed, seededRandom, spawnHerd, stepCritter } from './critters'
import { farmLayout, type FarmLayout, farmPx, type Insets, NO_INSETS, OBJECT_LABEL_ROOM } from './farmLayout'
import { frame, type Frame, type Rect } from './layout'
import { type Bulb, farmLamps, wireY } from './farmLights'
import { bakeLightmap } from './lightmap'
import { easeDarkness, nightLook } from './nightLook'
import { penKitRuns } from './penKitPaint'
import { spriteContext } from './scene'

export type FarmObjectId = 'barn' | 'compost' | 'sign'

const INK = 0x3a2420
const PAPER = 0xfff0d8
const GOLD = 0xffcf3f
const DIRT = 0xc98d55
const DIRT_LO = 0x9a6337
const DIRT_HI = 0xdba36b
const HOLE = 0x8a5530
const HOLE_SHADE = 0x6e3f24
const HOLE_RIM = 0xb37a46
const WOOD = 0x9a5a2c
const WOOD_LO = 0x6b3a1a
const BAR_FILL = 0xa6e88a
/** Tint on a ripe crop the farmhand can't store (its shelf is full). */
const STUCK_TINT = 0xb4b4a8
/** Unlit bulb glass by day; lit core and its glow by night. */
const GLASS = 0xf3e6c4
const BULB_LIT = 0xfff6cf
const BULB_GLOW = 0xffb347
/** Pen floor and fence colours; `speckW` is the width of a floor speckle (ripples are wider than mud). */
const PEN_LOOK: Record<AnimalId, { floor: number; speck: number; speckW: number; rail: number; post: number }> = {
  pork: { floor: 0xb07a4a, speck: 0x96643a, speckW: 1, rail: WOOD, post: WOOD_LO },
  shrimp: { floor: 0x4aa3df, speck: 0x7fc6ef, speckW: 3, rail: 0x7fc6ef, post: 0x3a86c0 },
  oyster: { floor: 0x3f8fc4, speck: 0x7fc6ef, speckW: 3, rail: 0x7fc6ef, post: 0x2f6f9c },
  crab: { floor: 0xe3c98f, speck: 0x4aa3df, speckW: 3, rail: WOOD, post: WOOD_LO },
  duck: { floor: 0x8fc77a, speck: 0x4aa3df, speckW: 3, rail: WOOD, post: WOOD_LO },
  poultry: { floor: 0xe7c66a, speck: 0xc9a54a, speckW: 1, rail: WOOD, post: WOOD_LO },
}
const OBJECTS: readonly FarmObjectId[] = ['barn', 'compost', 'sign']

/** Share of ground tiles that are plain grass; the rest carry clover, flowers or stones. */
const PLAIN_GRASS = 0.6
/** A baby is drawn at this fraction of the adult sprite and grows with the pen's progress. */
const BABY_SCALE = 0.5
/** CSS room in a pen kept clear for its name (top) and progress bar (bottom). */
const PEN_TOP_ROOM = 22
const PEN_BOTTOM_ROOM = 14
const FLOAT_SEC = 0.9
const PIXEL_FONT = '"Jersey 10", monospace'

/** "+" marker on an empty plot. Uses the shared palette (k ink, w highlight). */
const PLUS: Sprite = { w: 7, h: 7, rows: ['..kkk..', '..kwk..', 'kkkwkkk', 'kwwwwwk', 'kkkwkkk', '..kwk..', '..kkk..'] }

interface PlotView {
  hole: Graphics
  crop: Graphics
  plus: Graphics
  bar: Graphics
  sign: Graphics
  price: CashText
  /** Art-pixel cell. */
  cell: Rect
  holeKey: string
  cropKey: string
  barFill: number
}

interface PenView {
  herd: Critter[]
  bodies: Graphics[]
  herdLayer: Container
  bubble: Container
  bar: Graphics
  timer: Text
  /** Art-pixel rect of the pen. */
  rect: Rect
  /** CSS-pixel box the herd's feet stay in. */
  box: Rect
  rand: () => number
  barFill: number
}

interface Floater {
  text: Text
  age: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function countdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec - 1e-9))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Top-down backyard farm: pens with roaming animals, a 3×3 field and the farm buildings. */
export class FarmScene {
  private readonly world = new Container()
  private readonly ground = new PixiSprite()
  private readonly bg = new Graphics()
  private readonly trees = new Container()
  private readonly field = new Container()
  private readonly pensLayer = new Container()
  private readonly objectsLayer = new Container()
  private readonly hits = new Container()
  /** Poles, festoon wires and unlit bulbs, under the night tint. */
  private readonly lamps = new Graphics()
  /** Baked night lightmap: dark everywhere but the pools under the lamps. */
  private readonly night = new PixiSprite()
  /** The bulbs burning, over the night tint. */
  private readonly nightLit = new Graphics()
  private readonly labels = new Container()
  private readonly plots: PlotView[] = []
  private readonly pens = new Map<AnimalId, PenView>()
  private readonly objects = new Map<FarmObjectId, Graphics>()
  private readonly floaters: Floater[] = []
  private f: Frame
  private layout: FarmLayout
  /** The pens the current location shows, left to right; the others are kept but hidden. */
  private penIds: readonly AnimalId[] = pensFor(0)
  private size: { w: number; h: number; insets: Insets } = { w: 0, h: 0, insets: NO_INSETS }
  private clock = 0
  private darkGoal = 0
  private darkShown: number | null = null
  private reduceMotion = false
  private plotTap: (i: number) => void = () => {}
  private penTap: (a: AnimalId) => void = () => {}
  private objectTap: (id: FarmObjectId) => void = () => {}

  constructor(
    app: Application,
    private readonly formatCash: (d: Decimal) => string,
    private readonly dpr = 1,
  ) {
    this.world.addChild(this.ground, this.bg, this.trees, this.field, this.pensLayer, this.objectsLayer, this.lamps, this.night, this.nightLit, this.hits)
    app.stage.addChild(this.world, this.labels)
    for (let i = 0; i < MAX_PLOTS; i++) this.plots.push(this.makePlot())
    for (const a of ANIMAL_IDS) this.pens.set(a, this.makePen(a))
    for (const id of OBJECTS) {
      const g = new Graphics()
      this.objects.set(id, g)
      this.objectsLayer.addChild(g)
    }
    const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
    this.reduceMotion = motion?.matches ?? false
    motion?.addEventListener('change', (e) => (this.reduceMotion = e.matches))
    this.layout = farmLayout(app.screen.width, app.screen.height)
    this.f = this.fit(app.screen.width, app.screen.height)
    this.resize(app.screen.width, app.screen.height)
    this.visible = false
  }

  get visible(): boolean {
    return this.world.visible
  }

  set visible(on: boolean) {
    this.world.visible = on
    this.labels.visible = on
  }

  onPlotTap(fn: (i: number) => void): void {
    this.plotTap = fn
  }

  onPenTap(fn: (a: AnimalId) => void): void {
    this.penTap = fn
  }

  onObjectTap(fn: (id: FarmObjectId) => void): void {
    this.objectTap = fn
  }

  /** CSS rect → art-pixel rect in the world. */
  private art(r: Rect): Rect {
    const { px } = this.f
    return { x: Math.round(r.x / px), y: Math.round(r.y / px), w: Math.round(r.w / px), h: Math.round(r.h / px) }
  }

  /** The shop's frame, with the art pixel shrunk on short screens so crops fit their plots. */
  private fit(w: number, h: number): Frame {
    const f = frame(w, h, this.dpr)
    const px = farmPx(f.px, this.dpr, this.layout)
    return { ...f, px, artW: w / px, artH: h / px }
  }

  /** `insets` are the screen's safe-area insets, so the farm stays clear of the overlay on notched phones. */
  resize(w: number, h: number, insets: Insets = NO_INSETS): void {
    this.size = { w, h, insets }
    this.layout = farmLayout(w, h, insets, this.penIds)
    this.f = this.fit(w, h)
    const { px } = this.f
    this.world.scale.set(px)
    this.drawBackground()
    this.drawTrees()

    for (const c of this.hits.removeChildren()) c.destroy()
    this.layout.plots.forEach((r, i) => {
      const v = this.plots[i]
      v.cell = this.art(r)
      v.holeKey = ''
      v.cropKey = ''
      v.barFill = -1
      // Centred on the sign's board (its top rows).
      v.price.position.set((v.cell.x + v.cell.w / 2) * px, (v.cell.y + v.cell.h - 4 - PRICE_SIGN.h + 7) * px)
      v.price.setStyle({ fontSize: Math.round(6 * px) })
      this.addHit(v.cell, () => this.plotTap(i))
    })
    this.penIds.forEach((a, i) => {
      const v = this.pens.get(a)!
      const css = this.layout.pens[a]!
      v.rect = this.art(css)
      const sw = ANIMAL[a].w * px
      const sh = ANIMAL[a].h * px
      const x0 = css.x + 6 + sw / 2
      const y0 = css.y + PEN_TOP_ROOM + sh
      v.box = { x: x0, y: y0, w: Math.max(0, css.x + css.w - 6 - sw / 2 - x0), h: Math.max(0, css.y + css.h - PEN_BOTTOM_ROOM - y0) }
      v.herd = spawnHerd(a, v.box, 17 + i * 101)
      v.barFill = -1
      v.timer.style.fontSize = Math.round(6 * px)
      v.timer.position.set((v.rect.x + v.rect.w - 4) * px, (v.rect.y + 3) * px)
      const icon = INGREDIENT[a]
      v.bubble.position.set(v.rect.x + v.rect.w - icon.w - 6, v.rect.y + 4)
      this.addHit(v.rect, () => this.penTap(a))
    })
    for (const id of OBJECTS) this.addHit(this.art(this.layout[id]), () => this.objectTap(id))
    this.drawPenFloors()
    this.drawLamps()
  }

  /** Where the barn sprite stands, in art px (same placement as updateObjects). */
  private barnBox(): Rect {
    const r = this.art(this.layout.barn)
    return { x: r.x + Math.floor((r.w - BARN.w) / 2), y: r.y + r.h - Math.round(OBJECT_LABEL_ROOM / this.f.px) - BARN.h, w: BARN.w, h: BARN.h }
  }

  /** Farm lamps by day, their lit bulbs and the night lightmap they carve. */
  private drawLamps(): void {
    const L = farmLamps({ field: this.art(this.layout.field), pens: this.penIds.map((a) => this.pens.get(a)!.rect), barn: this.barnBox() })
    const g = this.lamps.clear()
    for (const p of L.poles) g.rect(p.x, p.top, 2, p.foot - p.top).fill(WOOD).rect(p.x + 1, p.top, 1, p.foot - p.top).fill(WOOD_LO)
    for (const w of L.wires) for (let x = w.x0 + 1; x <= w.x1; x++) g.rect(x, Math.round(wireY(w, x)), 1, 1).fill(INK)
    const glass = (b: Bulb, color: number) => g.rect(b.x, b.y, 2, 2).fill(color)
    for (const b of L.bulbs) {
      if (b.kind === 'pen') g.rect(b.x, b.y - 2, 1, 2).fill(INK)
      if (b.kind === 'lantern') g.rect(b.x - 1, b.y - 1, 4, 4).fill(INK)
      glass(b, GLASS)
    }

    const lit = this.nightLit.clear()
    for (const b of L.bulbs) {
      lit.rect(b.x - 1, b.y, 4, 2).fill({ color: BULB_GLOW, alpha: 0.6 }).rect(b.x, b.y - 1, 2, 4).fill({ color: BULB_GLOW, alpha: 0.6 })
      lit.rect(b.x, b.y, 2, 2).fill(BULB_LIT)
    }

    const w = Math.ceil(this.f.artW)
    const h = Math.ceil(this.f.artH)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.putImageData(new ImageData(bakeLightmap(w, h, L.lights), w, h), 0, 0)
    const old = this.night.texture
    const tex = Texture.from(canvas)
    tex.source.scaleMode = 'nearest'
    this.night.texture = tex
    if (old !== Texture.EMPTY) old.destroy(true)
  }

  private addHit(r: Rect, tap: () => void): void {
    const hit = new Container()
    hit.eventMode = 'static'
    hit.cursor = 'pointer'
    hit.hitArea = new Rectangle(r.x, r.y, r.w, r.h)
    hit.on('pointertap', tap)
    this.hits.addChild(hit)
  }

  // ---------- static art ----------

  private drawBackground(): void {
    const g = this.bg.clear()
    const W = Math.ceil(this.f.artW)
    const H = Math.ceil(this.f.artH)
    this.drawGround(W, H)

    // Dirt field with notched pixel corners, a lit top lip and a dark bottom lip.
    const fl = this.art(this.layout.field)
    const n = 3
    g.rect(fl.x + n, fl.y, fl.w - 2 * n, fl.h).fill(DIRT)
    g.rect(fl.x, fl.y + n, fl.w, fl.h - 2 * n).fill(DIRT)
    g.rect(fl.x + n, fl.y, fl.w - 2 * n, 1).fill(DIRT_HI)
    g.rect(fl.x + n, fl.y + fl.h - 2, fl.w - 2 * n, 2).fill(DIRT_LO)
  }

  /** Grass ground: the plain tile, with a seeded scatter of detail tiles, baked into one texture. */
  private drawGround(W: number, H: number): void {
    const T = GRASS_TILES[0].w
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')!
    const rand = seededRandom(5)
    for (let y = 0; y < H; y += T) {
      for (let x = 0; x < W; x += T) {
        const pick = rand() < PLAIN_GRASS ? 0 : 1 + Math.floor(rand() * (GRASS_TILES.length - 1))
        ctx.drawImage(tileCanvas(pick), x, y)
      }
    }
    const old = this.ground.texture
    const tex = Texture.from(canvas)
    tex.source.scaleMode = 'nearest'
    this.ground.texture = tex
    if (old !== Texture.EMPTY) old.destroy(true)
  }

  private drawTrees(): void {
    for (const c of this.trees.removeChildren()) c.destroy()
    const fl = this.art(this.layout.field)
    const W = this.f.artW
    const place = (s: Sprite, key: string, x: number, y: number) => {
      const t = new Graphics(spriteContext(key, s))
      t.position.set(Math.round(x), Math.round(y))
      this.trees.addChild(t)
    }
    // Half off the screen edges, framing the field.
    place(TREE_FRUIT, 'farm:tree-fruit', fl.x - TREE.w + 6, fl.y - 6)
    place(TREE, 'farm:tree', W - (W - fl.x - fl.w) - 6, fl.y + 4)
    place(TREE, 'farm:tree', fl.x - TREE.w + 4, fl.y + fl.h - TREE.h - 2)
    place(TREE_FRUIT, 'farm:tree-fruit', fl.x + fl.w - 4, fl.y + fl.h - TREE.h + 6)
  }

  /** Pen floors and fences; drawn into the background, under the animals. Pens with an art kit tile it. */
  private drawPenFloors(): void {
    const g = this.bg
    for (const a of this.penIds) {
      const r = this.pens.get(a)!.rect
      const look = PEN_LOOK[a]
      g.rect(r.x - 1, r.y - 1, r.w + 2, r.h + 2).fill(INK)
      const kit = PEN_KIT[a]
      if (kit) {
        for (const run of penKitRuns(kit, r.w, r.h, a.length * 31)) g.rect(r.x + run.x, r.y + run.y, run.len, 1).fill(run.color)
        continue
      }
      g.rect(r.x, r.y, r.w, r.h).fill(look.floor)
      // Speckles (mud, ripples or straw).
      const rand = seededRandom(a.length * 31)
      for (let k = 0; k < Math.floor((r.w * r.h) / 40); k++) {
        const x = r.x + 3 + Math.floor(rand() * (r.w - 6))
        const y = r.y + 3 + Math.floor(rand() * (r.h - 6))
        g.rect(x, y, look.speckW, 1).fill(look.speck)
      }
      // Two-pixel rail with posts every 6 px.
      g.rect(r.x, r.y, r.w, 2).fill(look.rail).rect(r.x, r.y + r.h - 2, r.w, 2).fill(look.rail)
      g.rect(r.x, r.y, 2, r.h).fill(look.rail).rect(r.x + r.w - 2, r.y, 2, r.h).fill(look.rail)
      for (let x = r.x; x < r.x + r.w; x += 6) g.rect(x, r.y, 1, 2).fill(look.post).rect(x, r.y + r.h - 2, 1, 2).fill(look.post)
      for (let y = r.y; y < r.y + r.h; y += 6) g.rect(r.x, y, 2, 1).fill(look.post).rect(r.x + r.w - 2, y, 2, 1).fill(look.post)
    }
  }

  private makePlot(): PlotView {
    const v: PlotView = {
      hole: new Graphics(),
      crop: new Graphics(),
      plus: new Graphics(spriteContext('farm:plus', PLUS)),
      bar: new Graphics(),
      sign: new Graphics(spriteContext('farm:price-sign', PRICE_SIGN)),
      price: new CashText({ fontFamily: PIXEL_FONT, fontSize: 12, fill: INK }),
      cell: { x: 0, y: 0, w: 0, h: 0 },
      holeKey: '',
      cropKey: '',
      barFill: -1,
    }
    this.field.addChild(v.hole, v.crop, v.plus, v.sign, v.bar)
    this.labels.addChild(v.price)
    return v
  }

  private makePen(a: AnimalId): PenView {
    const herdLayer = new Container()
    herdLayer.sortableChildren = true
    const bubble = new Container()
    const icon = INGREDIENT[a]
    bubble.addChild(
      new Graphics().rect(-2, -2, icon.w + 4, icon.h + 4).fill(INK).rect(-1, -1, icon.w + 2, icon.h + 2).fill(0xfffaf0),
      new Graphics(spriteContext(`farm:ing:${a}`, icon)),
    )
    const timer = new Text({ text: '', style: { fontFamily: PIXEL_FONT, fontSize: 14, fill: PAPER, stroke: { color: INK, width: 3 } } })
    timer.anchor.set(1, 0)
    const bar = new Graphics()
    this.pensLayer.addChild(herdLayer, bubble, bar)
    this.labels.addChild(timer)
    const bodies = Array.from({ length: 3 }, () => {
      const g = new Graphics()
      herdLayer.addChild(g)
      return g
    })
    return { herd: [], bodies, herdLayer, bubble, bar, timer, rect: { x: 0, y: 0, w: 0, h: 0 }, box: { x: 0, y: 0, w: 0, h: 0 }, rand: seededRandom(a.charCodeAt(0)), barFill: -1 }
  }

  // ---------- per frame ----------

  /** Advances animations and mirrors the farm in `s`. */
  update(dtSec: number, s: GameState): void {
    this.clock += dtSec
    const pens = pensFor(s.locationIndex)
    if (pens.join() !== this.penIds.join()) {
      // Moved location: lay the pen row out again for the new pens.
      this.penIds = pens
      this.resize(this.size.w, this.size.h, this.size.insets)
    }
    this.updatePlots(s)
    this.updatePens(s)
    this.updateObjects(s)
    this.updateFloaters(dtSec)
    this.darkGoal = darkness(hourOfDay(s.worldTimeSec))
    this.darkShown = this.darkShown === null ? this.darkGoal : easeDarkness(this.darkShown, this.darkGoal, dtSec)
    this.night.alpha = nightLook(this.darkShown).overlayAlpha
    this.night.visible = this.night.alpha > 0.001
    this.nightLit.alpha = this.night.alpha
    this.nightLit.visible = this.night.visible
  }

  /** Two-frame bob used by ripe crops and the pen product bubbles. */
  private bob(rate: number): number {
    return this.reduceMotion ? 0 : Math.floor(this.clock * rate) % 2
  }

  private updatePlots(s: GameState): void {
    const owned = s.farm.plots.length
    this.plots.forEach((v, i) => {
      const { cell } = v
      const cx = cell.x + Math.floor(cell.w / 2)
      const bottom = cell.y + cell.h - 4
      const plot = s.farm.plots[i]
      const locked = i >= owned
      const next = i === owned
      const holeKey = locked ? 'faded' : 'open'
      if (v.holeKey !== holeKey) {
        this.drawHole(v.hole, cx, bottom, Math.min(cell.w - 4, 20), locked)
        v.holeKey = holeKey
      }
      v.sign.visible = next
      v.price.visible = next && this.visible
      if (next) {
        v.sign.position.set(cx - Math.floor(PRICE_SIGN.w / 2), bottom - PRICE_SIGN.h + 2)
        const price = this.formatCash(plotCost(s))
        v.price.text = price
        v.price.scale.set(1)
        const room = (PRICE_SIGN.w - 2) * this.f.px
        if (v.price.width > room) v.price.scale.set(room / v.price.width)
      }
      const crop = !locked ? plot?.crop ?? null : null
      v.plus.visible = !locked && crop === null
      if (v.plus.visible) v.plus.position.set(cx - 3, bottom - 12)
      if (crop) {
        const p = plotProgress(s, i)
        const stage = plantStage(p)
        const sprite = PLANT_STAGES[crop][stage]
        const key = `${crop}:${stage}`
        if (key !== v.cropKey) {
          v.crop.context = spriteContext(`farm:plant:${crop}:${stage}`, sprite)
          v.cropKey = key
        }
        v.crop.visible = true
        const ripe = isRipe(s, i)
        v.crop.tint = isPlotStuck(s, i) ? STUCK_TINT : 0xffffff
        v.crop.position.set(cx - Math.floor(sprite.w / 2), bottom - sprite.h - 1 - (ripe ? this.bob(3) : 0))
        this.drawBar(v, ripe ? -1 : p, cx, bottom + 1, Math.min(cell.w - 6, 18))
      } else {
        v.crop.visible = false
        v.cropKey = ''
        this.drawBar(v, -1, 0, 0, 0)
      }
    })
  }

  /** Progress bar under a growing plot; `p` < 0 hides it. */
  private drawBar(v: { bar: Graphics; barFill: number }, p: number, cx: number, y: number, w: number): void {
    if (p < 0) {
      v.bar.visible = false
      v.barFill = -1
      return
    }
    v.bar.visible = true
    const inner = w - 2
    const fill = Math.round(inner * clamp(p, 0, 1))
    if (fill === v.barFill) return
    v.barFill = fill
    const x = cx - Math.floor(w / 2)
    v.bar.clear().rect(x, y, w, 3).fill(INK)
    if (fill > 0) v.bar.rect(x + 1, y + 1, fill, 1).fill(BAR_FILL)
  }

  /** A round plot hole drawn in whole pixels: rim, dark lip on top, soil below. */
  private drawHole(g: Graphics, cx: number, bottom: number, w: number, faded: boolean): void {
    g.clear()
    const h = 7
    for (let row = 0; row < h; row++) {
      const t = (row + 0.5 - h / 2) / (h / 2)
      const half = Math.round((w / 2) * Math.sqrt(Math.max(0, 1 - t * t)))
      const y = bottom - h + row
      g.rect(cx - half - 1, y, 2 * half + 2, 1).fill(HOLE_RIM)
      if (half > 0) g.rect(cx - half, y, 2 * half, 1).fill(row < 2 ? HOLE_SHADE : HOLE)
    }
    g.alpha = faded ? 0.4 : 1
  }

  private updatePens(s: GameState): void {
    const { px } = this.f
    for (const a of ANIMAL_IDS) {
      const v = this.pens.get(a)!
      if (!this.penIds.includes(a)) {
        v.herdLayer.visible = v.bubble.visible = v.timer.visible = v.bar.visible = false
        continue
      }
      v.bar.visible = true
      const started = s.farm.pens[a].startedAtSec !== null
      const ready = penReady(s, a)
      const p = penProgress(s, a)
      v.herdLayer.visible = started
      v.bubble.visible = ready
      v.bubble.pivot.y = this.bob(3)
      v.timer.visible = started && !ready && this.visible
      if (v.timer.visible) v.timer.text = countdown((1 - p) * CROPS[a].growSec)
      this.drawBar(v, started && !ready ? p : -1, v.rect.x + Math.floor(v.rect.w / 2), v.rect.y + v.rect.h - 6, v.rect.w - 10)
      if (!started) continue
      // Babies grow into adults; quantised so the pixels don't shimmer every frame.
      const k = Math.round((BABY_SCALE + (1 - BABY_SCALE) * p) * 16) / 16
      v.herd.forEach((c, i) => {
        if (!this.reduceMotion) stepCritter(c, v.box, this.clock, v.rand, critterPecks(a), critterSpeed(a))
        const pos = critterPos(c, this.clock)
        const walking = c.mode === 'walk' && this.clock < c.untilSec
        const swims = CRITTER[a].swims
        const frameRate = walking ? 6 : swims ? 3 : 0
        const step = this.reduceMotion || frameRate === 0 ? 0 : (Math.floor(this.clock * frameRate + i) % 2)
        const body = v.bodies[i]
        const sprite = step ? ANIMAL_STEP[a] : ANIMAL[a]
        body.context = spriteContext(`farm:animal:${a}:${step}`, sprite)
        body.pivot.set(sprite.w / 2, sprite.h)
        body.scale.set(c.face * k, k)
        const peck = c.mode === 'peck' && !this.reduceMotion ? Math.floor(this.clock * 4) % 2 : 0
        body.position.set(Math.round(pos.x / px), Math.round(pos.y / px) - (walking ? step : 0) + peck)
        body.zIndex = body.y
        body.visible = true
      })
      for (let i = v.herd.length; i < v.bodies.length; i++) v.bodies[i].visible = false
    }
  }

  private updateObjects(s: GameState): void {
    const { px } = this.f
    const sprites: Record<FarmObjectId, [string, Sprite]> = {
      barn: ['farm:barn', BARN],
      compost: ['farm:compost', COMPOST],
      sign: s.farm.hasFarmhand ? ['farm:farmhand', FARMHAND] : ['farm:hire-sign', HIRE_SIGN],
    }
    for (const id of OBJECTS) {
      const [key, sprite] = sprites[id]
      const g = this.objects.get(id)!
      g.context = spriteContext(key, sprite)
      const r = this.art(this.layout[id])
      g.position.set(r.x + Math.floor((r.w - sprite.w) / 2), r.y + r.h - Math.round(OBJECT_LABEL_ROOM / px) - sprite.h)
    }
  }

  private updateFloaters(dtSec: number): void {
    const { px } = this.f
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const fl = this.floaters[i]
      fl.age += dtSec
      fl.text.y -= 14 * px * dtSec
      fl.text.alpha = 1 - (fl.age / FLOAT_SEC) ** 2
      if (fl.age >= FLOAT_SEC) {
        fl.text.destroy()
        this.floaters.splice(i, 1)
      }
    }
  }

  /** Harvest floats ("+N") over the plot or pen they came from. */
  play(events: readonly GameEvent[]): void {
    if (!this.visible) return
    const { px } = this.f
    for (const e of events) {
      if (e.type !== 'harvested') continue
      const r = 'plot' in e.from ? this.plots[e.from.plot]?.cell : (this.penIds.includes(e.from.pen) ? this.pens.get(e.from.pen)?.rect : undefined)
      if (!r) continue
      const text = new Text({
        text: `+${e.amount}`,
        style: { fontFamily: PIXEL_FONT, fontSize: Math.round(9 * px), fill: GOLD, stroke: { color: INK, width: Math.round(1.4 * px) } },
      })
      text.anchor.set(0.5)
      text.position.set((r.x + r.w / 2) * px, (r.y + r.h * 0.35) * px)
      this.labels.addChild(text)
      this.floaters.push({ text, age: 0 })
    }
  }
}

const tileCanvases: HTMLCanvasElement[] = []

/** A grass tile rasterised once to its own canvas. */
function tileCanvas(i: number): HTMLCanvasElement {
  let c = tileCanvases[i]
  if (c) return c
  const s = GRASS_TILES[i]
  c = document.createElement('canvas')
  c.width = s.w
  c.height = s.h
  const ctx = c.getContext('2d')!
  for (const r of spriteRuns(s)) {
    ctx.fillStyle = hex(r.color)
    ctx.fillRect(r.x, r.y, r.len, 1)
  }
  tileCanvases[i] = c
  return c
}
