import { Application, Container, Graphics, Text } from 'pixi.js'
import { STATION_BY_ID, STATIONS } from '../core/data'
import type { Decimal } from '../core/decimal'
import { cookSec, levelCost } from '../core/economy'
import type { GameEvent, GameState, StationId } from '../core/types'
import { queueSlot, stationRect } from './layout'

const COLORS: Record<StationId, number> = {
  'moo-ping': 0xe85d3a,
  'som-tam': 0x7bbf3a,
  'pad-thai': 0xf2a93b,
  'kuay-tiew': 0xc94f7c,
  'cha-thai': 0xd98a3a,
}
const LOCKED = 0x8a8a8a
const MOVE_SEC = 0.3
const FLOAT_SEC = 0.9

interface StationView {
  root: Container
  bg: Graphics
  bar: Graphics
  level: Text
  ready: Text
}

interface CustomerView {
  root: Container
  from: { x: number; y: number }
  to: { x: number; y: number }
  t: number
}

interface Floater {
  text: Text
  age: number
}

export class ShopScene {
  onStationTap: (id: StationId) => void = () => {}
  private readonly stations = new Map<StationId, StationView>()
  private readonly customers = new Map<number, CustomerView>()
  private readonly floaters: Floater[] = []
  private readonly world = new Container()
  private readonly pops = new Map<StationId, number>()
  private w = 0
  private h = 0

  constructor(
    private readonly app: Application,
    private readonly formatCash: (d: Decimal) => string,
  ) {
    app.stage.addChild(this.world)
    for (const def of STATIONS) this.stations.set(def.id, this.makeStation(def.id))
    this.resize(app.screen.width, app.screen.height)
  }

  private makeStation(id: StationId): StationView {
    const def = STATION_BY_ID[id]
    const root = new Container()
    root.eventMode = 'static'
    root.cursor = 'pointer'
    root.on('pointertap', () => this.onStationTap(id))
    const bg = new Graphics()
    const emoji = new Text({ text: def.emoji, style: { fontSize: 30 } })
    emoji.anchor.set(0.5)
    emoji.label = 'emoji'
    const name = new Text({ text: def.nameTh, style: { fontSize: 13, fill: 0xffffff, fontWeight: '700' } })
    name.anchor.set(0.5)
    name.label = 'name'
    const level = new Text({ text: '', style: { fontSize: 11, fill: 0xffffff, align: 'center' } })
    level.anchor.set(0.5)
    const ready = new Text({ text: '✓', style: { fontSize: 22, fill: 0xffffff, fontWeight: '900' } })
    ready.anchor.set(0.5)
    const bar = new Graphics()
    root.addChild(bg, emoji, name, level, bar, ready)
    this.world.addChild(root)
    return { root, bg, bar, level, ready }
  }

  resize(w: number, h: number): void {
    this.w = w
    this.h = h
    STATIONS.forEach((def, i) => {
      const r = stationRect(i, w, h)
      const v = this.stations.get(def.id)!
      v.root.position.set(r.x + r.w / 2, r.y + r.h / 2)
      v.root.pivot.set(r.w / 2, r.h / 2)
      v.root.getChildByLabel('emoji')!.position.set(r.w / 2, r.h * 0.3)
      v.root.getChildByLabel('name')!.position.set(r.w / 2, r.h * 0.55)
      v.level.position.set(r.w / 2, r.h * 0.72)
      v.ready.position.set(r.w - 10, 12)
    })
  }

  sync(s: GameState): void {
    STATIONS.forEach((def, i) => {
      const st = s.stations[def.id]
      const v = this.stations.get(def.id)!
      const r = stationRect(i, this.w, this.h)
      const locked = st.level === 0
      v.bg.clear().roundRect(0, 0, r.w, r.h, 12).fill(locked ? LOCKED : COLORS[def.id]).stroke({ width: 3, color: 0x2b1d14 })
      v.level.text = locked ? `🔒\n${this.formatCash(levelCost(def, 0))}` : `Lv ${st.level}${st.hasChef ? ' 👩‍🍳' : ''}`
      v.ready.visible = st.readyFor !== null
      const progress = st.cooking ? 1 - st.cooking.remainingSec / cookSec(def, st.level) : st.readyFor !== null ? 1 : 0
      v.bar.clear().roundRect(6, r.h - 14, r.w - 12, 8, 4).fill(0x2b1d14)
      if (progress > 0) v.bar.roundRect(6, r.h - 14, (r.w - 12) * Math.min(1, progress), 8, 4).fill(0xfff3c4)
    })

    const present = new Set(s.queue.map((c) => c.id))
    for (const [id, view] of this.customers) {
      if (!present.has(id)) {
        view.root.destroy({ children: true })
        this.customers.delete(id)
      }
    }
    s.queue.forEach((c, i) => {
      let view = this.customers.get(c.id)
      const slot = queueSlot(i, this.w, this.h)
      if (!view) {
        view = this.makeCustomer(c.stationId)
        view.root.position.set(this.w + 40, slot.y)
        this.customers.set(c.id, view)
      }
      if (view.to.x !== slot.x || view.to.y !== slot.y) {
        view.from = { x: view.root.x, y: view.root.y }
        view.to = slot
        view.t = 0
      }
    })
  }

  private makeCustomer(order: StationId): CustomerView {
    const root = new Container()
    const body = new Graphics().circle(0, 0, 18).fill(0xffd8a8).stroke({ width: 3, color: 0x2b1d14 })
    const bubble = new Text({ text: STATION_BY_ID[order].emoji, style: { fontSize: 18 } })
    bubble.anchor.set(0.5)
    bubble.position.set(0, -32)
    root.addChild(body, bubble)
    this.world.addChild(root)
    return { root, from: { x: 0, y: 0 }, to: { x: Number.NaN, y: Number.NaN }, t: 1 }
  }

  play(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'dishReady') this.pops.set(e.stationId, 0)
      if (e.type === 'served') this.floatAmount(e.stationId, e.amount)
    }
  }

  private floatAmount(id: StationId, amount: Decimal): void {
    const i = STATIONS.findIndex((d) => d.id === id)
    const r = stationRect(i, this.w, this.h)
    const text = new Text({
      text: `+${this.formatCash(amount)}`,
      style: { fontSize: 18, fill: 0xffe14d, fontWeight: '900', stroke: { color: 0x2b1d14, width: 4 } },
    })
    text.anchor.set(0.5)
    text.position.set(r.x + r.w / 2, r.y)
    this.world.addChild(text)
    this.floaters.push({ text, age: 0 })
  }

  /** Advances animations by real time. */
  update(dtSec: number): void {
    for (const v of this.customers.values()) {
      if (v.t >= 1) continue
      v.t = Math.min(1, v.t + dtSec / MOVE_SEC)
      const k = 1 - (1 - v.t) ** 3
      v.root.position.set(v.from.x + (v.to.x - v.from.x) * k, v.from.y + (v.to.y - v.from.y) * k)
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]
      f.age += dtSec
      f.text.y -= 40 * dtSec
      f.text.alpha = 1 - f.age / FLOAT_SEC
      if (f.age >= FLOAT_SEC) {
        f.text.destroy()
        this.floaters.splice(i, 1)
      }
    }
    for (const [id, age] of this.pops) {
      const next = age + dtSec
      const v = this.stations.get(id)!
      v.root.scale.set(1 + 0.12 * Math.sin(Math.min(1, next / 0.25) * Math.PI))
      if (next >= 0.25) this.pops.delete(id)
      else this.pops.set(id, next)
    }
  }
}
