import { Application, Container, Graphics, GraphicsContext, Text } from 'pixi.js'
import {
  CHECK,
  CUSTOMER,
  DISH,
  LOCK,
  OUTFITS,
  type Palette,
  type Sprite,
  spriteRuns,
  VENDOR,
} from '../art/pixels'
import { STATIONS } from '../core/data'
import type { Decimal } from '../core/decimal'
import { cookSec, levelCost } from '../core/economy'
import type { GameEvent, GameState, StationId } from '../core/types'
import { CashText } from './cashText'
import { CART_H, CART_W, type Frame, frame, queueSlotArt, SLOT, slotX } from './layout'

const INK = 0x3a2420
const C = {
  sidewalk: 0xe9c9a6,
  sidewalkLine: 0xd6b08a,
  curb: 0xcdbca4,
  curbShade: 0x9a8c7a,
  grass: 0x6fb35c,
  grassDark: 0x4f9a45,
  grassLight: 0x8fcf6a,
  road: 0x9d968f,
  roadDark: 0x8a837c,
  roadLight: 0xaba49d,
  lane: 0xf2e3c4,
  wood: 0xb8743f,
  woodLight: 0xd8975a,
  woodDark: 0x8a5230,
  cream: 0xfff1d6,
  red: 0xd9473b,
  redDark: 0xa8302b,
  teal: 0x2f9e9a,
  tealDark: 0x1f6f6c,
  wall: 0xf0dcb4,
  steel: 0xb7bcc2,
  steelDark: 0x6b7076,
  coal: 0x4a3a36,
  ember: 0xf27a2e,
  bulb: 0xffe58a,
  glow: 0xffd56a,
  trayIn: 0x6e3f22,
  bubbleRing: 0xf39a3a,
  gold: 0xffd447,
} as const

const MOVE_SEC = 0.45
const LEAVE_SEC = 0.6
const FLOAT_SEC = 0.9
const STEAM_EVERY = 0.22
const STEAM_LIFE = 0.8
const LANTERNS = [12, 38, 74, 100]

const CHEF_MINI: Sprite = { w: 5, h: 5, rows: ['.k.k.', 'kwkwk', 'kwwwk', '.kwk.', '.kkk.'] }

/** Shared drawing contexts so many views can reuse one set of draw calls. */
const contexts = new Map<string, GraphicsContext>()
function spriteContext(key: string, s: Sprite, swap: Palette = {}): GraphicsContext {
  let ctx = contexts.get(key)
  if (!ctx) {
    ctx = new GraphicsContext()
    for (const r of spriteRuns(s, swap)) ctx.rect(r.x, r.y, r.len, 1).fill(r.color)
    contexts.set(key, ctx)
  }
  return ctx
}

function silhouette(s: Sprite, color: number): GraphicsContext {
  const swap: Palette = {}
  for (const row of s.rows) for (const ch of row) if (ch !== '.') swap[ch] = color
  return spriteContext(`sil:${s.rows.join('')}`, s, swap)
}

/** Order bubble: a pixel ellipse with an ink edge, orange ring and a tail. */
function bubbleContext(): GraphicsContext {
  const cached = contexts.get('bubble')
  if (cached) return cached
  const ctx = new GraphicsContext()
  const W = 16
  const H = 15
  const cx = (W - 1) / 2
  const cy = (H - 1) / 2
  const inside = (x: number, y: number, shrink: number) =>
    ((x - cx) / (cx + 0.5 - shrink)) ** 2 + ((y - cy) / (cy + 0.5 - shrink)) ** 2 <= 1
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!inside(x, y, 0)) continue
      const color = !inside(x, y, 1) ? INK : !inside(x, y, 2) ? C.bubbleRing : C.cream
      ctx.rect(x, y, 1, 1).fill(color)
    }
  }
  ctx.rect(6, H - 1, 4, 1).fill(C.bubbleRing)
  ctx.rect(6, H, 4, 1).fill(INK)
  ctx.rect(7, H, 2, 1).fill(C.bubbleRing)
  ctx.rect(7, H + 1, 2, 1).fill(INK)
  contexts.set('bubble', ctx)
  return ctx
}

function hash(n: number): number {
  let x = (n ^ 0x9e3779b9) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return (x ^ (x >>> 16)) >>> 0
}

interface StationView {
  root: Container
  tray: Graphics
  dish: Graphics
  lock: Graphics
  chef: Graphics
  check: Graphics
  bar: Graphics
  label: CashText
  steamClock: number
}

interface CustomerView {
  root: Container
  body: Graphics
  from: { x: number; y: number }
  to: { x: number; y: number }
  t: number
}

interface Leaver {
  view: CustomerView
  dir: number
  age: number
}

interface Particle {
  g: Graphics
  age: number
  vx: number
}

interface Floater {
  text: CashText
  age: number
}

const PIXEL_FONT = '"Jersey 10", monospace'
const THAI_FONT = '"Chakra Petch", system-ui, sans-serif'

export class ShopScene {
  onStationTap: (id: StationId) => void = () => {}
  private readonly world = new Container()
  private readonly bg = new Graphics()
  private readonly cart = new Container()
  private readonly cartArt = new Graphics()
  private readonly glow = new Graphics()
  private readonly vendor = new Graphics(spriteContext('vendor', VENDOR))
  private readonly people = new Container()
  private readonly fx = new Container()
  private readonly labels = new Container()
  private readonly sign: Text
  private readonly stations = new Map<StationId, StationView>()
  private readonly customers = new Map<number, CustomerView>()
  private readonly leavers: Leaver[] = []
  private readonly particles: Particle[] = []
  private readonly floaters: Floater[] = []
  private readonly pops = new Map<StationId, number>()
  private readonly cooking = new Set<StationId>()
  private f: Frame
  private clock = 0

  constructor(
    private readonly app: Application,
    private readonly formatCash: (d: Decimal) => string,
    private readonly dpr = 1,
  ) {
    this.glow.blendMode = 'add'
    this.cart.addChild(this.cartArt, this.vendor, this.glow)
    this.world.addChild(this.bg, this.cart, this.people, this.fx)
    app.stage.addChild(this.world, this.labels)
    this.sign = new Text({
      text: 'อร่อยริมทาง',
      style: { fontFamily: THAI_FONT, fontWeight: '700', fontSize: 16, fill: C.redDark },
    })
    this.sign.anchor.set(0.5)
    this.labels.addChild(this.sign)
    this.drawCart()
    for (const def of STATIONS) this.stations.set(def.id, this.makeStation(def.id))
    this.f = frame(app.screen.width, app.screen.height, dpr)
    this.resize(app.screen.width, app.screen.height)
  }

  resize(w: number, h: number): void {
    this.f = frame(w, h, this.dpr)
    const { px, cartX, cartY } = this.f
    this.world.scale.set(px)
    this.cart.position.set(cartX, cartY)
    this.drawBackground()
    this.sign.position.set((cartX + CART_W / 2) * px, (cartY + 5.5) * px)
    this.sign.style.fontSize = Math.round(6 * px)
    STATIONS.forEach((def, i) => {
      const v = this.stations.get(def.id)!
      const cx = cartX + slotX(i) + SLOT.w / 2
      v.label.position.set(cx * px, (cartY + SLOT.trayY + 18.5) * px)
      v.label.setStyle({ fontSize: Math.round(5.5 * px) })
    })
    for (const view of this.customers.values()) view.t = Math.min(view.t, 0.999)
  }

  // ---------- static art ----------

  private drawBackground(): void {
    const g = this.bg.clear()
    const W = Math.ceil(this.f.artW)
    const H = Math.ceil(this.f.artH)
    const { cartY } = this.f
    const walkEnd = cartY + 4
    const grassEnd = walkEnd + 10
    const roadEnd = H - 16

    g.rect(0, 0, W, walkEnd).fill(C.sidewalk)
    for (let y = 9; y < walkEnd; y += 10) g.rect(0, y, W, 1).fill(C.sidewalkLine)
    for (let row = 0; row * 10 < walkEnd; row++) {
      for (let x = row % 2 ? 8 : 0; x < W; x += 16) g.rect(x, row * 10, 1, 9).fill(C.sidewalkLine)
    }

    g.rect(0, walkEnd, W, 1).fill(C.curb).rect(0, walkEnd + 1, W, 1).fill(C.curbShade)
    g.rect(0, walkEnd + 2, W, grassEnd - walkEnd - 4).fill(C.grass)
    for (let x = 0; x < W; x += 3) {
      const r = hash(x)
      if (r % 3 === 0) g.rect(x, walkEnd + 3 + (r % 5), 1, 2).fill(C.grassDark)
      if (r % 7 === 0) g.rect(x + 1, walkEnd + 2 + (r % 4), 1, 1).fill(C.grassLight)
    }
    g.rect(0, grassEnd - 2, W, 1).fill(C.curb).rect(0, grassEnd - 1, W, 1).fill(C.curbShade)

    g.rect(0, grassEnd, W, roadEnd - grassEnd).fill(C.road)
    for (let i = 0; i < (W * (roadEnd - grassEnd)) / 40; i++) {
      const r = hash(i + 7919)
      const x = r % W
      const y = grassEnd + ((r >>> 12) % (roadEnd - grassEnd))
      g.rect(x, y, 1, 1).fill(r % 2 ? C.roadDark : C.roadLight)
    }
    const row0 = queueSlotArt(0, this.f).y
    const row1 = queueSlotArt(5, this.f).y
    for (const y of [cartY + CART_H - 22, Math.round((row0 + row1) / 2) - 8]) {
      for (let x = -4; x < W; x += 18) g.rect(x, y, 10, 2).fill(C.lane)
    }

    g.rect(0, roadEnd, W, 1).fill(C.curbShade).rect(0, roadEnd + 1, W, 2).fill(C.curb)
    g.rect(0, roadEnd + 3, W, H - roadEnd - 3).fill(C.sidewalk)
    for (let x = 4; x < W; x += 16) g.rect(x, roadEnd + 3, 1, H).fill(C.sidewalkLine)

    // Shop banners on the far sidewalk, either side of the cart.
    const { cartX } = this.f
    for (const bx of [cartX - 6, cartX + CART_W + 2]) {
      if (bx < 2 || bx > W - 6) continue
      const top = Math.max(2, walkEnd - 34)
      g.rect(bx + 1, top, 2, walkEnd - top + 2).fill(INK)
      g.rect(bx - 2, top + 2, 8, 20).fill(INK)
      g.rect(bx - 1, top + 3, 6, 18).fill(C.red)
      g.rect(bx - 1, top + 3, 6, 2).fill(C.gold)
      g.rect(bx, top + 8, 4, 1).fill(C.gold).rect(bx + 1, top + 10, 2, 4).fill(C.cream)
      g.rect(bx - 1, top + 19, 6, 2).fill(C.gold)
    }

    // Cart shadow on the road.
    g.rect(cartX + 4, cartY + CART_H - 6, CART_W - 4, 6).fill({ color: INK, alpha: 0.22 })
  }

  private drawCart(): void {
    const g = this.cartArt
    const stripes = [C.red, C.cream, C.teal, C.cream]

    // Interior.
    g.rect(6, 20, 100, 31).fill(C.wall)
    g.rect(8, 35, 96, 2).fill(C.woodDark)
    const bottles: [number, number][] = [[17, C.red], [23, C.teal], [30, C.gold], [44, 0x78c24a], [65, C.red], [80, C.gold], [86, C.teal], [93, C.red]]
    for (const [x, col] of bottles) g.rect(x, 29, 4, 6).fill(INK).rect(x + 1, 30, 2, 5).fill(col).rect(x + 1, 28, 2, 1).fill(INK)
    // Pot (left) and charcoal grill (right).
    g.rect(12, 38, 16, 12).fill(INK).rect(13, 39, 14, 11).fill(C.steel).rect(13, 39, 14, 2).fill(C.steelDark)
    g.rect(15, 42, 2, 6).fill(0xd8dde2)
    g.rect(80, 42, 24, 8).fill(INK).rect(81, 43, 22, 7).fill(C.coal)
    for (let x = 82; x < 103; x += 3) g.rect(x, 47, 2, 1).fill(C.ember)
    for (let x = 83; x < 102; x += 5) g.rect(x, 41, 1, 4).fill(C.wood).rect(x - 1, 42, 3, 2).fill(0x9a5a32)

    // Poles.
    for (const x of [3, 106]) g.rect(x, 10, 4, 68).fill(INK).rect(x + 1, 10, 2, 68).fill(C.wood)

    // Awning with scalloped edge.
    g.rect(1, 11, 110, 12).fill(INK)
    for (let i = 0; i < 14; i++) {
      const sx = 2 + i * 8 - 1
      const col = stripes[i % 4]
      const x0 = Math.max(2, sx)
      const x1 = Math.min(110, sx + 8)
      g.rect(x0, 12, x1 - x0, 10).fill(col)
      g.rect(x0, 12, x1 - x0, 2).fill({ color: INK, alpha: 0.12 })
      if (x1 - x0 < 8) continue
      g.rect(sx, 22, 8, 1).fill(col)
      g.rect(sx + 1, 23, 6, 1).fill(col)
      g.rect(sx + 2, 24, 4, 1).fill(col)
      g.rect(sx, 23, 1, 1).fill(INK).rect(sx + 7, 23, 1, 1).fill(INK)
      g.rect(sx + 1, 24, 1, 1).fill(INK).rect(sx + 6, 24, 1, 1).fill(INK)
      g.rect(sx + 2, 25, 4, 1).fill(INK)
    }

    // Sign board on the roof.
    g.rect(26, 9, 2, 3).fill(INK).rect(84, 9, 2, 3).fill(INK)
    g.rect(20, 0, 72, 11).fill(INK).rect(21, 1, 70, 9).fill(C.cream)
    g.rect(21, 8, 70, 2).fill(C.gold)

    // Lanterns on strings.
    for (const x of LANTERNS) {
      g.rect(x, 25, 1, 2).fill(INK)
      g.rect(x - 1, 27, 3, 4).fill(INK).rect(x, 28, 1, 2).fill(C.bulb)
    }

    // Counter.
    g.rect(1, 49, 110, 5).fill(INK).rect(2, 50, 108, 2).fill(C.woodLight).rect(2, 52, 108, 1).fill(C.wood)
    g.rect(1, 53, 110, 24).fill(INK).rect(2, 54, 108, 22).fill(C.wood)
    for (let x = 2; x < 110; x += 4) g.rect(x, 54, 1, 22).fill({ color: C.woodDark, alpha: 0.35 })

    // Skirt with a diamond band.
    g.rect(1, 76, 110, 14).fill(INK).rect(2, 77, 108, 12).fill(C.red)
    g.rect(2, 78, 108, 1).fill(C.cream).rect(2, 87, 108, 1).fill(C.cream)
    for (let x = 2; x < 106; x += 8) {
      g.rect(x + 4, 80, 1, 1).fill(C.teal)
      g.rect(x + 3, 81, 3, 1).fill(C.teal)
      g.rect(x + 2, 82, 5, 1).fill(C.gold)
      g.rect(x + 3, 83, 3, 1).fill(C.teal)
      g.rect(x + 4, 84, 1, 1).fill(C.teal)
    }

    // Leg and wheel.
    g.rect(10, 90, 5, 10).fill(INK).rect(11, 90, 3, 9).fill(C.woodDark)
    const wx = 86
    const wy = 92
    const R = 9
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y)
        if (d > R + 0.4) continue
        if (d > R - 0.8) g.rect(wx + x, wy + y, 1, 1).fill(INK)
        else if (d > R - 2.2) g.rect(wx + x, wy + y, 1, 1).fill(C.woodDark)
        else if (x === 0 || y === 0 || Math.abs(x) === Math.abs(y) || d < 1.5) g.rect(wx + x, wy + y, 1, 1).fill(INK)
      }
    }

    this.vendor.position.set(50, 38)
  }

  private makeStation(id: StationId): StationView {
    const i = STATIONS.findIndex((d) => d.id === id)
    const root = new Container()
    const sx = slotX(i)
    root.position.set(sx + SLOT.w / 2, SLOT.trayY + 7)
    root.pivot.set(SLOT.w / 2, 7)
    root.eventMode = 'static'
    root.cursor = 'pointer'
    root.hitArea = {
      contains: (x: number, y: number) =>
        x >= 0 && x < SLOT.w && y >= SLOT.hitTop - SLOT.trayY && y < SLOT.hitBottom - SLOT.trayY,
    }
    root.on('pointertap', () => this.onStationTap(id))
    const tray = new Graphics()
    tray.rect(0, 0, SLOT.w, 14).fill(INK).rect(1, 1, SLOT.w - 2, 12).fill(C.trayIn)
    tray.rect(1, 1, SLOT.w - 2, 1).fill({ color: INK, alpha: 0.4 })
    const dish = new Graphics(spriteContext(`dish:${id}`, DISH[id]))
    dish.position.set(3, 1)
    const lock = new Graphics(spriteContext('lock', LOCK))
    lock.position.set(6, 3)
    const chef = new Graphics(spriteContext('chef-mini', CHEF_MINI))
    chef.position.set(-1, -3)
    const check = new Graphics(spriteContext('check', CHECK))
    check.position.set(SLOT.w - 5, -4)
    const bar = new Graphics()
    root.addChild(tray, dish, lock, bar, chef, check)
    this.cart.addChild(root)
    const label = new CashText({ fontFamily: PIXEL_FONT, fontSize: 16, fill: C.cream })
    this.labels.addChild(label)
    return { root, tray, dish, lock, chef, check, bar, label, steamClock: 0 }
  }

  // ---------- state sync ----------

  sync(s: GameState): void {
    this.cooking.clear()
    for (const def of STATIONS) {
      const st = s.stations[def.id]
      const v = this.stations.get(def.id)!
      const locked = st.level === 0
      const progress = st.cooking ? 1 - st.cooking.remainingSec / cookSec(def, st.level) : st.readyFor !== null ? 1 : 0
      if (st.cooking) this.cooking.add(def.id)

      v.lock.visible = locked
      v.chef.visible = st.hasChef
      v.check.visible = st.readyFor !== null
      v.dish.context = locked ? silhouette(DISH[def.id], 0x4a2a1a) : spriteContext(`dish:${def.id}`, DISH[def.id])
      v.dish.alpha = locked ? 1 : st.readyFor !== null ? 1 : 0.4 + 0.6 * Math.min(1, progress)

      v.bar.clear().rect(0, 14, SLOT.w, 3).fill(INK)
      if (!locked && progress > 0) v.bar.rect(1, 15, Math.max(1, Math.round((SLOT.w - 2) * Math.min(1, progress))), 1).fill(C.gold)

      const text = locked ? this.formatCash(levelCost(def, 0)) : `Lv ${st.level}`
      v.label.text = text
      v.label.setStyle({ fill: locked ? C.gold : C.cream })
    }

    const present = new Set(s.queue.map((c) => c.id))
    for (const [id, view] of this.customers) {
      if (present.has(id)) continue
      this.customers.delete(id)
      this.leavers.push({ view, dir: view.root.x < this.f.artW / 2 ? -1 : 1, age: 0 })
    }
    s.queue.forEach((c, i) => {
      let view = this.customers.get(c.id)
      const slot = queueSlotArt(i, this.f)
      if (!view) {
        view = this.makeCustomer(c.id, c.stationId)
        const fromRight = hash(c.id) % 2 === 0
        view.root.position.set(fromRight ? this.f.artW + 16 : -16, slot.y + 6)
        this.customers.set(c.id, view)
      }
      if (view.to.x !== slot.x || view.to.y !== slot.y) {
        view.from = { x: view.root.x, y: view.root.y }
        view.to = slot
        view.t = 0
      }
    })
    this.people.children.sort((a, b) => a.y - b.y)
  }

  private makeCustomer(id: number, order: StationId): CustomerView {
    const variant = hash(id * 2654435761) % CUSTOMER.length
    const outfit = hash(id * 40503 + 17) % OUTFITS.length
    const root = new Container()
    const shadow = new Graphics().rect(-5, -1, 10, 2).fill({ color: INK, alpha: 0.25 }).rect(-4, 1, 8, 1).fill({ color: INK, alpha: 0.18 })
    const body = new Graphics(spriteContext(`cust:${variant}:${outfit}`, CUSTOMER[variant], OUTFITS[outfit]))
    body.position.set(-6, -16)
    const bubble = new Graphics(bubbleContext())
    bubble.position.set(-8, -34)
    const dish = new Graphics(spriteContext(`dish:${order}`, DISH[order]))
    dish.position.set(-6, -32)
    root.addChild(shadow, body, bubble, dish)
    this.people.addChild(root)
    return { root, body, from: { x: 0, y: 0 }, to: { x: Number.NaN, y: Number.NaN }, t: 1 }
  }

  play(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'dishReady') this.pops.set(e.stationId, 0)
      if (e.type === 'served') this.floatAmount(e.stationId, e.amount)
    }
  }

  private floatAmount(id: StationId, amount: Decimal): void {
    const i = STATIONS.findIndex((d) => d.id === id)
    const { px, cartX, cartY } = this.f
    const text = new CashText({
      fontFamily: PIXEL_FONT,
      fontSize: Math.round(8 * px),
      fill: C.gold,
      stroke: { color: INK, width: Math.round(1.4 * px) },
    })
    text.text = `+${this.formatCash(amount)}`
    text.position.set((cartX + slotX(i) + SLOT.w / 2) * px, (cartY + SLOT.trayY - 4) * px)
    this.labels.addChild(text)
    this.floaters.push({ text, age: 0 })
  }

  // ---------- animation ----------

  /** Advances animations by real time. */
  update(dtSec: number): void {
    this.clock += dtSec
    const { px } = this.f
    const step = Math.floor(this.clock * 8) % 2

    for (const v of this.customers.values()) {
      if (v.t >= 1) {
        v.body.y = -16
        continue
      }
      v.t = Math.min(1, v.t + dtSec / MOVE_SEC)
      const k = 1 - (1 - v.t) ** 2
      v.root.position.set(Math.round(v.from.x + (v.to.x - v.from.x) * k), Math.round(v.from.y + (v.to.y - v.from.y) * k))
      v.body.y = -16 - step
    }

    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const l = this.leavers[i]
      l.age += dtSec
      l.view.root.x = Math.round(l.view.root.x + l.dir * 90 * dtSec)
      l.view.body.y = -16 - step
      l.view.root.alpha = 1 - l.age / LEAVE_SEC
      if (l.age >= LEAVE_SEC) {
        l.view.root.destroy({ children: true })
        this.leavers.splice(i, 1)
      }
    }

    // Lantern glow flicker.
    const gl = this.glow.clear()
    LANTERNS.forEach((x, i) => {
      const a = 0.14 + 0.06 * Math.sin(this.clock * 3 + i * 1.7)
      // A stepped pixel disc around the bulb.
      for (const [w, h] of [[9, 3], [7, 5], [5, 7], [3, 9]]) gl.rect(x - (w - 1) / 2, 29 - (h - 1) / 2, w, h).fill({ color: C.glow, alpha: a })
    })

    // Steam from stations that are cooking.
    STATIONS.forEach((def, i) => {
      const v = this.stations.get(def.id)!
      if (!this.cooking.has(def.id)) return
      v.steamClock += dtSec
      while (v.steamClock >= STEAM_EVERY) {
        v.steamClock -= STEAM_EVERY
        const g = new Graphics().rect(0, 0, 1, 1).fill(C.cream)
        const r = hash(Math.floor(this.clock * 1000) + i)
        g.position.set(this.f.cartX + slotX(i) + 5 + (r % 8), this.f.cartY + SLOT.trayY + 2)
        this.fx.addChild(g)
        this.particles.push({ g, age: 0, vx: ((r >>> 8) % 3) - 1 })
      }
    })
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.age += dtSec
      p.g.y -= 10 * dtSec
      p.g.x += p.vx * 2 * dtSec
      p.g.alpha = 0.9 * (1 - p.age / STEAM_LIFE)
      if (p.age >= STEAM_LIFE) {
        p.g.destroy()
        this.particles.splice(i, 1)
      }
    }

    for (const v of this.stations.values()) if (v.check.visible) v.check.y = -4 - step

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]
      f.age += dtSec
      f.text.y -= 14 * px * dtSec
      f.text.alpha = 1 - (f.age / FLOAT_SEC) ** 2
      if (f.age >= FLOAT_SEC) {
        f.text.destroy({ children: true })
        this.floaters.splice(i, 1)
      }
    }

    for (const [id, age] of this.pops) {
      const next = age + dtSec
      const v = this.stations.get(id)!
      v.root.scale.set(1 + 0.15 * Math.sin(Math.min(1, next / 0.25) * Math.PI))
      if (next >= 0.25) this.pops.delete(id)
      else this.pops.set(id, next)
    }
  }
}
