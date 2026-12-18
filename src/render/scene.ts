import { Application, Assets, Container, Graphics, GraphicsContext, Rectangle, Sprite as PixiSprite, Text, Texture, TilingSprite } from 'pixi.js'
import { darkness, hourOfDay } from '../core/daytime'
import { bakeLightmap, characterTint, type Light, lightAt, NIGHT_ALPHA, NIGHT_RGB } from './lightmap'
import { type LocationTheme, type Paint, stageOf, themeFor } from './themes'
import { RIM_CHAR, rimOf } from './rimLight'
import { easeDarkness, nightLook } from './nightLook'
import {
  ANIM_FPS,
  type Anim,
  CHAR_SCALE,
  CHILD_FPS,
  CHILD_H,
  CHILD_OUTFITS,
  type ChildAnim,
  type ChildHair,
  childFrame,
  childFrameCount,
  CUSTOMER_OUTFITS,
  type Gear,
  type Hair,
  customerFrame,
  EMOTE_BUBBLE,
  EMOTE_DRAW,
  type Emote,
  EMOTES,
  ORDER_BUBBLE,
  type Fidget,
  fidgetSec,
  frameCount,
  jumpRows,
  type Mood,
  type View,
  VENDOR_COUNTER_ROW,
  VENDOR_SHEET,
  VENDOR_FPS,
  VENDOR_FRAMES,
  type VendorAnim,
  vendorFrame,
  VENDOR_W,
  WOK_CX,
  WOK_X,
  wokFrame,
} from '../art/characters'
import {
  CHECK,
  DISH,
  LOCK,
  type Palette,
  type Sprite,
  spriteRuns,
} from '../art/pixels'
import { dishFor, STATIONS } from '../core/data'
import type { Decimal } from '../core/decimal'
import { cookSec, levelCost, patienceSec } from '../core/economy'
import { SHEET_CUSTOMERS, type SheetId, sheetFrameIndex, sheetSprite } from '../art/sheetCustomers'
import { drawnFidgets, sheetFidgetFrame, sheetFidgetSec } from '../art/sheetFidgets'
import type { ArchetypeId } from '../core/customers'
import type { BoostId, Customer, GameEvent, GameState, StationId, UpgradeId } from '../core/types'
import { visitorLook } from './visitorLook'
import { DECOR } from '../art/decor'
import { CashText } from './cashText'
import { DEFAULT_SHOP_NAMES, shopNameOrDefault } from '../core/shopName'
import { arcPoint, FLIGHT_SEC, type Point, squash, SQUASH_SEC } from './serveFx'
import { decorLights, decorPieces, type DecorTiers } from './decor'
import { archetypeLook, type Feeling, facingFor, fidgetGap, pickFidget, queueFeeling, queueView, patienceLeft, patienceTone, type PatienceTone } from './customerLook'
import { auntieTarget, cookTarget, type StationWork, vendorLook, vendorTarget } from './vendorLook'
import { aisleY, CART_H, CART_W, type Frame, frame, queueSlotArt, ROOF_SIGN, SLOT, slotX, visitorSpotArt } from './layout'

/** Menu art is about 24px across; the cart's trays and order bubbles hold 12, so it is drawn at half size. */
const DISH_DRAW = 0.5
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
  patienceOk: 0x5cc46a,
  gold: 0xffd447,
} as const

/** Customer walking speed, art pixels per second. */
const WALK_SPEED = 70
const MIN_MOVE_SEC = 0.35
/** After being served they walk off eating, showing a heart or note this long. */
const EAT_SEC = 1.2
/** How far past the screen edge someone walks before they are removed. */
const OFFSCREEN = 16
/** Vendor: walking speed inside the cart, where they stand when free, and the cart's counter top. */
const VENDOR_SPEED = 60
const VENDOR_HOME = 56
/** The auntie (hired with the waiter): where she waits, and how far she keeps from the vendor's centre. */
const AUNTIE_HOME = 88
const AUNTIE_GAP = 22
/** Wider on the side the vendor holds the wok out. */
const AUNTIE_WOK_GAP = 36
/** Seconds with nothing to serve before she goes back to her spot. */
const AUNTIE_IDLE_SEC = 3
const VENDOR_MIN_X = 20
const VENDOR_MAX_X = 92
const COUNTER_Y = 51
const SERVE_SEC = 0.5
const CHEER_SEC = 1.4
const EXCITED_SEC = 0.8
const FLOAT_SEC = 0.9
const STEAM_EVERY = 0.22
/** The roof sign board in cart art px (the blank board in every shop's art), and the width its text may fill. */
const SIGN_BOARD = ROOF_SIGN
const SIGN_TEXT_W = 64
/** Sparks: a burst from the tray when cooking starts, and a twinkle where a served dish lands. */
const SPARK_LIFE = 0.4
const SPARK_GRAVITY = 140
const SPARK_COLORS = [C.gold, 0xff8a3d, C.cream] as const
const STEAM_LIFE = 0.8
/** Wok smoke: a puff this often while the vendor cooks, each living this long. */
const SMOKE_EVERY = 0.14
const SMOKE_LIFE = 1.4
const SMOKE = 0xd6d0ca
const SMOKE_SHADE = 0xa89f97
/** Warm highlight where lantern light catches a customer's hair and shoulders. */
const RIM_COLOR = 0xffc46e
/** Customers within this many art px of the cart's middle are lit from straight above. */
const RIM_SIDE_DEADZONE = 18

const CHEF_MINI: Sprite = { w: 5, h: 5, rows: ['.k.k.', 'kwkwk', 'kwwwk', '.kwk.', '.kkk.'] }

/** Shared drawing contexts so many views can reuse one set of draw calls. */
const contexts = new Map<string, GraphicsContext>()
export function spriteContext(key: string, s: Sprite, swap: Palette = {}): GraphicsContext {
  let ctx = contexts.get(key)
  if (!ctx) {
    ctx = new GraphicsContext()
    for (const r of spriteRuns(s, swap)) ctx.rect(r.x, r.y, r.len, 1).fill(r.color)
    contexts.set(key, ctx)
  }
  return ctx
}

/** A locked dish: its shape in one flat colour. */
function silhouette(s: Sprite, color: number): GraphicsContext {
  const swap: Palette = {}
  for (const row of s.rows) for (const ch of row) if (ch !== '.') swap[ch] = color
  return dishContextOf(`sil:${s.rows.join('')}`, s, swap)
}

/**
 * A menu icon fitted into the 12x12 box the cart's trays, order bubbles and thrown dishes were laid
 * out for: the art is about 24px across, so it is drawn at DISH_DRAW, centred in the box.
 */
function dishContextOf(key: string, s: Sprite, swap: Palette = {}): GraphicsContext {
  let ctx = contexts.get(key)
  if (!ctx) {
    ctx = new GraphicsContext()
    const ox = (12 - s.w * DISH_DRAW) / 2
    const oy = (12 - s.h * DISH_DRAW) / 2
    for (const r of spriteRuns(s, swap)) ctx.rect(ox + r.x * DISH_DRAW, oy + r.y * DISH_DRAW, r.len * DISH_DRAW, DISH_DRAW).fill(r.color)
    contexts.set(key, ctx)
  }
  return ctx
}

/** The anger mark over a customer is drawn smaller than the other emotes. */
const ANGER_DRAW = 0.55
/** Order bubble: the drawn ORDER_BUBBLE, its ring recoloured. Drawn at EMOTE_DRAW. */
function bubbleContext(ring: number = C.bubbleRing): GraphicsContext {
  return spriteContext(`bubble:${ring}`, ORDER_BUBBLE, ring === C.bubbleRing ? {} : { o: ring })
}

/** How long a blink keeps the eyes shut. */
const BLINK_SEC = 0.12

/** Seconds between one customer's blinks: 2–5 s, irregular but repeatable. */
function blinkGap(seed: number, n: number): number {
  return 2 + (hash(seed * 31 + n * 977) % 1000) / 1000 * 3
}

/** Draws a theme's rectangles into a Pixi Graphics. */
function painter(g: Graphics): Paint {
  return (x, y, w, h, color, alpha) => {
    g.rect(x, y, w, h).fill(alpha === undefined ? color : { color, alpha })
  }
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

/** A special visitor by the cart: walks in, waits with a "!" bubble, walks off. */
interface VisitorView {
  root: Container
  body: Graphics
  emote: Container
  boost: BoostId
  fromX: number
  toX: number
  t: number
  dur: number
  leaving: boolean
  clock: number
  key: string
}

interface CustomerView {
  root: Container
  body: Graphics
  /** Rim light over the body, drawn from the same frame. */
  rim: Graphics
  rimKey: string
  order: Container
  orderBubble: Graphics
  patience: Graphics
  /** Last drawn bar fill (art px) and tone, to skip redundant redraws. */
  patienceKey: string
  patienceTone: PatienceTone
  /** Their dish is on a station right now; the bubble turns gold and bobs. */
  cooking: boolean
  emote: Container
  emoteBubble: Graphics
  emoteIcon: Graphics
  archetype: ArchetypeId
  outfit: number
  hair: Hair
  gear: Gear
  /** Drawn from an imported sheet instead of customerFrame. */
  sheet: SheetId | null
  /** The kid a family brings along, standing just in front and to one side. */
  child: ChildView | null
  seed: number
  from: { x: number; y: number }
  to: { x: number; y: number }
  /** Waypoints still to walk after `to`; the last one is where they are headed. */
  path: { x: number; y: number }[]
  t: number
  dur: number
  /** Art px per second for the walk now under way. */
  speed: number
  facing: View
  animClock: number
  anim: Anim
  /** Seconds until the next blink starts; negative while the eyes are shut. */
  blinkIn: number
  blinks: number
  /** The fidget playing now, if any, and seconds of plain waiting until the next one. */
  fidget: Fidget | null
  fidgetIn: number
  fidgets: number
  feeling: Feeling
  key: string
  emoteKey: Emote | null
}

interface ChildView {
  body: Graphics
  rim: Graphics
  outfit: number
  hair: ChildHair
  anim: ChildAnim
  clock: number
  key: string
  rimKey: string
}

interface Leaver {
  view: CustomerView
  dir: number
  age: number
  /** Ran out of patience: skips eating and stomps off. */
  angry: boolean
}

interface Particle {
  g: Graphics
  age: number
  vx: number
}

interface Puff extends Particle {
  /** Drawn size step; the puff swells as it rises. */
  size: number
  seed: number
  /** Unrounded position; the drawing snaps to whole pixels. */
  x: number
  y: number
}

interface Spark {
  g: Graphics
  age: number
  x: number
  y: number
  vx: number
  vy: number
}

/** A served dish in the air, homing on the customer even as they step away. */
interface Flight {
  g: Graphics
  from: Point
  to: CustomerView
  age: number
}

interface Floater {
  text: CashText
  age: number
}

const PIXEL_FONT = '"Jersey 10", monospace'
/** Muted cream for the serve float's market line. */
const MARKET_NOTE = 0xd9c9a8
const THAI_FONT = '"Chakra Petch", system-ui, sans-serif'

export class ShopScene {
  onStationTap: (id: StationId) => void = () => {}
  onCustomerTap: (customerId: number) => void = () => {}
  onSignTap: () => void = () => {}
  /** Text of the serve float's market line, e.g. "ตลาด −฿0.3" (cost already formatted). */
  /** Formats the amounts in serve floats; finer than the cost labels. */
  formatFloat: (d: Decimal) => string = (d) => this.formatCash(d)
  marketLabel: (cost: string) => string = (cost) => `−${cost}`
  /** The visitor by the cart was tapped. */
  onVisitorTap: () => void = () => {}
  private readonly world = new Container()
  /** The location's street art tiles, under the painted backdrop. */
  private readonly bgTiles = new Container()
  private readonly bg = new Graphics()
  private readonly cart = new Container()
  private readonly cartArt = new Graphics()
  /** The shop's counter, over the vendor; empty for shops drawn in one layer. */
  private readonly cartFront = new Graphics()
  /** The current location's look; the shop and backdrop are redrawn when it changes. */
  private theme: LocationTheme = themeFor(0)
  /** Darkens window patches that show the outside sky, on top of an indoor location's lighter night. */
  private readonly skyNight = new Graphics()
  /** The location's lamps, neon and lit windows, fading in over the night tint. */
  private readonly nightLit = new Graphics()
  /** Decor on the road in front of the cart, under the night tint and the customers. */
  private readonly decorStreet = new Container()
  /** Decor hung on the cart, over its art and under the vendor. */
  private readonly decorCart = new Container()
  private decorTiers: DecorTiers = { seats: 0, promo: 0, tips: 0, shade: 0 }
  /** Null until the first sync, so a loaded save doesn't sparkle all its decor. */
  private decorKey: string | null = null
  private patienceMax = 45
  private readonly glow = new Graphics()
  /** Baked night lightmap over the street, under the lantern glow and effects. */
  private readonly night = new PixiSprite()
  /** Holds the glow above the night tint, aligned with the cart. */
  private readonly glowLayer = new Container()
  private darknessGoal = 0
  /** The stall's lights in art px, for lighting customers to match the lightmap. */
  private lights: Light[] = []
  private darknessShown: number | null = null
  private readonly vendor = new Container()
  private readonly vendorBody = new Graphics()
  /** Body and wok; mirrored so the wok is always held out toward the middle of the cart. */
  private readonly vendorRig = new Container()
  private readonly wok = new Graphics()
  private wokKey = -1
  /** 1: wok on the vendor's right (screen right), -1: mirrored to the left. */
  private wokSide = 1
  private readonly vendorEmote = new Container()
  private readonly vendorEmoteBubble = new Graphics(spriteContext('emote-bubble', EMOTE_BUBBLE))
  private readonly vendorEmoteIcon = new Graphics()
  private vendorX = VENDOR_HOME
  private vendorGoal = VENDOR_HOME
  private vendorAnim: VendorAnim = 'idle'
  private vendorClock = 0
  private vendorKey = ''
  private vendorEmoteKey: Emote | null = null
  /** The auntie who serves once the waiter is hired. Drawn behind the vendor. */
  private readonly auntie = new Container()
  private readonly auntieBody = new Graphics()
  private auntieX = AUNTIE_HOME
  private auntieGoal = AUNTIE_HOME
  /** A dish was served and she is on her way to hand it over. */
  private auntiePending = false
  private auntieIdleSec = 0
  private auntieServeSec = 0
  private auntieCheerSec = 0
  private auntieAnim: VendorAnim = 'idle'
  private auntieClock = 0
  private auntieKey = ''
  /** The cook who comes with the first hired chef and works the chefs' stations. Drawn behind the vendor. */
  private readonly cook = new Container()
  private readonly cookRig = new Container()
  private readonly cookBody = new Graphics()
  private readonly cookWok = new Graphics()
  private cookX = VENDOR_HOME
  private cookGoal: number | null = null
  private cookCheerSec = 0
  private cookAnim: VendorAnim = 'idle'
  private cookClock = 0
  private cookKey = ''
  private cookWokKey = -1
  private cookWokSide = 1
  private cookSmokeClock = 0
  /** False until the first sync, so a loaded save doesn't play her arrival cheer. */
  private cookSeen = false
  /** Null until the first sync, so a loaded save doesn't play the hiring cheer. */
  private hasWaiter: boolean | null = null
  private serveSec = 0
  private cheerSec = 0
  private excitedSec = 0
  private work: StationWork[] = []
  private queueLen = 0
  private levels = new Map<StationId, number>()
  private locationIndex = 0
  private readonly people = new Container()
  private readonly fx = new Container()
  private readonly labels = new Container()
  private readonly sign: Text
  private readonly stations = new Map<StationId, StationView>()
  private readonly customers = new Map<number, CustomerView>()
  private readonly leavers: Leaver[] = []
  private visitor: VisitorView | null = null
  /** A timed boost is running: the cart glows warm. */
  private boosted = false
  private readonly boostGlow = new Graphics()
  private readonly walkedOut = new Set<number>()
  private readonly particles: Particle[] = []
  private readonly puffs: Puff[] = []
  private smokeClock = 0
  private readonly floaters: Floater[] = []
  private readonly sparks: Spark[] = []
  private readonly flights: Flight[] = []
  private readonly squishes = new Map<StationId, number>()
  private readonly pops = new Map<StationId, number>()
  private readonly cooking = new Set<StationId>()
  private f: Frame
  private clock = 0
  /** Title screen up: the bulbs burn brighter (titleGlow eases toward it). */
  private titleOn = false
  private titleGlow = 0

  constructor(
    private readonly app: Application,
    private readonly formatCash: (d: Decimal) => string,
    private readonly dpr = 1,
  ) {
    this.glow.blendMode = 'add'
    this.auntieBody.scale.set(CHAR_SCALE)
    this.auntie.addChild(this.auntieBody)
    this.auntie.visible = false
    this.cookBody.scale.set(CHAR_SCALE)
    this.cookWok.visible = false
    this.cookRig.addChild(this.cookWok, this.cookBody)
    this.cook.addChild(this.cookRig)
    this.cook.visible = false
    this.cart.addChild(this.cartArt, this.decorCart, this.auntie, this.cook, this.vendor, this.cartFront)
    this.glowLayer.addChild(this.glow, this.boostGlow)
    this.boostGlow.blendMode = 'add'
    // A soft gold halo around the cart, fading outward; its alpha pulses while boosted.
    for (let i = 0; i < 4; i++) {
      this.boostGlow.rect(-i - 1, -i - 1, CART_W + 2 * i + 2, CART_H + 2 * i + 2).stroke({ color: C.gold, width: 1, alpha: 1 - i * 0.22 })
    }
    this.boostGlow.alpha = 0
    // Customers stand above the night tint and are lit one by one, so the light can fall on them.
    this.world.addChild(this.bgTiles, this.bg, this.cart, this.decorStreet, this.night, this.skyNight, this.nightLit, this.glowLayer, this.people, this.fx)
    app.stage.addChild(this.world, this.labels)
    this.sign = new Text({
      text: DEFAULT_SHOP_NAMES.th,
      style: { fontFamily: THAI_FONT, fontWeight: '700', fontSize: 16, fill: C.redDark },
    })
    this.sign.anchor.set(0.5)
    this.labels.addChild(this.sign)
    // The roof sign board (see SIGN_BOARD) opens the rename dialog.
    const signHit = new Container()
    signHit.eventMode = 'static'
    signHit.cursor = 'pointer'
    signHit.hitArea = { contains: (x: number, y: number) => x >= SIGN_BOARD.x && x < SIGN_BOARD.x + SIGN_BOARD.w && y >= 0 && y < SIGN_BOARD.h }
    signHit.on('pointertap', () => this.onSignTap())
    this.cart.addChild(signHit)
    this.setupVendor()
    this.drawShop()
    for (const def of STATIONS) this.stations.set(def.id, this.makeStation(def.id))
    this.f = frame(app.screen.width, app.screen.height, dpr)
    this.resize(app.screen.width, app.screen.height)
  }

  /** Hidden while the farm is shown; the shop keeps simulating underneath. */
  get visible(): boolean {
    return this.world.visible
  }

  set visible(on: boolean) {
    this.world.visible = on
    this.labels.visible = on
  }

  /** Brighter, stuttering cart bulbs while the title screen is over the shop. */
  setTitleLights(on: boolean): void {
    this.titleOn = on
  }

  resize(w: number, h: number): void {
    this.f = frame(w, h, this.dpr)
    const { px, cartX, cartY } = this.f
    this.world.scale.set(px)
    this.cart.position.set(cartX, cartY)
    this.glowLayer.position.set(cartX, cartY)
    this.drawBackground()
    this.drawDecor()
    this.bakeNight()
    this.sign.position.set((cartX + CART_W / 2) * px, (cartY + 5.5) * px)
    this.sign.style.fontSize = Math.round(6 * px)
    this.fitSign()
    STATIONS.forEach((def, i) => {
      const v = this.stations.get(def.id)!
      const cx = cartX + slotX(i) + SLOT.w / 2
      v.label.position.set(cx * px, (cartY + SLOT.trayY + 18.5) * px)
      v.label.setStyle({ fontSize: Math.round(5.5 * px) })
    })
    for (const view of this.customers.values()) view.t = Math.min(view.t, 0.999)
    const v = this.visitor
    if (v && !v.leaving) {
      const spot = visitorSpotArt(this.f)
      v.root.y = spot.y
      this.visitorLeg(v, spot.x)
    }
  }

  // ---------- static art ----------

  /** Rebuilds the night lightmap for the current layout, one texel per art pixel. */
  private bakeNight(): void {
    const w = Math.ceil(this.f.artW)
    const h = Math.ceil(this.f.artH)
    const lights = (this.lights = [
      ...this.theme.lights(stageOf(this.f)),
      ...decorLights(this.decorTiers, this.f),
    ])
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    canvas.getContext('2d')!.putImageData(new ImageData(bakeLightmap(w, h, lights), w, h), 0, 0)
    const old = this.night.texture
    const tex = Texture.from(canvas)
    tex.source.scaleMode = 'nearest'
    this.night.texture = tex
    if (old !== Texture.EMPTY) old.destroy(true)
  }

  /** Places the decor for the current tiers and layout. */
  private drawDecor(): void {
    for (const layer of [this.decorStreet, this.decorCart]) for (const c of layer.removeChildren()) c.destroy()
    for (const p of decorPieces(this.decorTiers, this.f)) {
      const g = new Graphics(spriteContext(`decor:${p.sprite}`, DECOR[p.sprite]))
      g.position.set(p.x, p.y)
      ;(p.layer === 'cart' ? this.decorCart : this.decorStreet).addChild(g)
    }
  }

  /** A burst of gold sparks over the pieces an item just gained. */
  private sparkleDecor(item: UpgradeId): void {
    for (const p of decorPieces(this.decorTiers, this.f)) {
      if (p.item !== item) continue
      const s = DECOR[p.sprite]
      const ox = p.layer === 'cart' ? this.f.cartX : 0
      const oy = p.layer === 'cart' ? this.f.cartY : 0
      for (let k = 0; k < 6; k++) {
        const r = hash(Math.floor(this.clock * 1000) + k * 31 + p.x)
        const g = new Graphics().rect(0, 0, 1, 1).fill(C.gold)
        g.position.set(ox + p.x + (r % s.w), oy + p.y + ((r >>> 8) % s.h))
        this.fx.addChild(g)
        this.particles.push({ g, age: 0, vx: ((r >>> 4) % 3) - 1 })
      }
    }
  }

  private syncDecor(s: GameState): void {
    const key = JSON.stringify(s.upgrades)
    if (key === this.decorKey) return
    const before = this.decorTiers
    this.decorTiers = { ...s.upgrades }
    this.drawDecor()
    this.bakeNight()
    if (this.decorKey !== null) {
      for (const id of Object.keys(this.decorTiers) as UpgradeId[]) if (this.decorTiers[id] > before[id]) this.sparkleDecor(id)
    }
    this.decorKey = key
  }

  private drawBackground(): void {
    const stage = stageOf(this.f)
    const p = painter(this.bg.clear())
    for (const c of this.bgTiles.removeChildren()) c.destroy()
    const tiles = this.theme.tiles
    if (tiles && tiles.urls.every((u) => Assets.cache.has(u))) {
      for (const t of tiles.place(stage)) {
        if (t.w <= 0 || t.h <= 0) continue
        const s = new TilingSprite({ texture: Assets.get<Texture>(t.url), width: t.w, height: t.h })
        s.position.set(t.x, t.y)
        s.tilePosition.set(t.offsetX ?? 0, t.offsetY ?? 0)
        this.bgTiles.addChild(s)
      }
      tiles.drawOver(p, stage)
    } else {
      this.theme.drawBackdrop(p, stage)
      // Swap the painted fallback for the art once it has loaded.
      if (tiles) void this.loadTiles(tiles.urls)
    }
    const sky = this.skyNight.clear()
    const [r, g, b] = NIGHT_RGB
    for (const w of this.theme.sky(stage)) sky.rect(w.x, w.y, w.w, w.h).fill((r << 16) | (g << 8) | b)
    sky.visible = false
    const lit = this.nightLit.clear()
    this.theme.drawNight?.(painter(lit), stage)
    lit.visible = false
  }

  private async loadTiles(urls: readonly string[]): Promise<void> {
    try {
      // Pixi only treats http(s) as URLs, so it resolves "/assets/x.png" against capacitor://localhost
      // to "capacitor://assets/x.png" and fails in the iOS app. Hand it absolute URLs, keyed by the originals.
      const loaded = await Assets.load<Texture>(urls.map((u) => ({ alias: u, src: new URL(u, location.href).href })))
      for (const tex of Object.values(loaded)) tex.source.scaleMode = 'nearest'
    } catch (err) {
      console.warn('[scene] street tiles failed to load; keeping painted backdrop', String(err))
      return // Keep the painted backdrop.
    }
    if (this.theme.tiles?.urls === urls) this.drawBackground()
  }

  /** Paints the current location's shop and its sign color. */
  private drawShop(): void {
    this.theme.drawShop(painter(this.cartArt.clear()))
    const front = this.cartFront.clear()
    if (this.theme.drawShopFront) this.theme.drawShopFront(painter(front))
    for (const v of this.stations.values()) v.tray.visible = !this.theme.traysInArt
    this.sign.style.fill = this.theme.signInk
  }

  /** Builds the vendor rig on the shop; done once, the shop art is redrawn under it. */
  private setupVendor(): void {
    this.vendorEmote.addChild(this.vendorEmoteBubble, this.vendorEmoteIcon)
    this.vendorEmote.scale.set(EMOTE_DRAW)
    this.vendorEmote.position.set(17 + VENDOR_SHEET.dx, -4)
    this.vendorEmote.visible = false
    this.vendorBody.scale.set(CHAR_SCALE)
    this.wok.position.x = WOK_X + VENDOR_SHEET.dx
    this.wok.visible = false
    this.vendorRig.addChild(this.wok, this.vendorBody)
    this.vendor.addChild(this.vendorRig, this.vendorEmote)
    this.vendor.y = COUNTER_Y - VENDOR_SHEET.counterRow * CHAR_SCALE
    this.auntie.y = this.vendor.y
    this.cook.y = this.vendor.y
    this.cookWok.position.x = WOK_X + VENDOR_SHEET.dx
  }

  /** The sprite a station slot shows at the current location. */
  private dishContext(slot: StationId): GraphicsContext {
    const { id } = dishFor(this.locationIndex, slot)
    return dishContextOf(`dish:${id}`, DISH[id])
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
        x >= -SLOT.gap / 2 && x < SLOT.w + SLOT.gap / 2 && y >= SLOT.hitTop - SLOT.trayY && y < SLOT.hitBottom - SLOT.trayY,
    }
    root.on('pointertap', () => {
      if (this.levels.get(id)) this.squishes.set(id, 0)
      this.onStationTap(id)
    })
    const tray = new Graphics()
    tray.rect(0, 0, SLOT.w, 14).fill(INK).rect(1, 1, SLOT.w - 2, 12).fill(C.trayIn)
    tray.rect(1, 1, SLOT.w - 2, 1).fill({ color: INK, alpha: 0.4 })
    tray.visible = !this.theme.traysInArt
    const dish = new Graphics(this.dishContext(id))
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

  /** `lang` names a shop the player has not named. */
  sync(s: GameState, lang: 'th' | 'en'): void {
    this.locationIndex = s.locationIndex
    const name = shopNameOrDefault(s.shopName, lang)
    if (name !== this.sign.text) {
      this.sign.text = name
      this.fitSign()
    }
    const theme = themeFor(s.locationIndex)
    if (theme !== this.theme) {
      this.theme = theme
      this.drawShop()
      this.drawBackground()
      this.bakeNight()
    }
    this.patienceMax = patienceSec(s)
    this.syncDecor(s)
    this.darknessGoal = darkness(hourOfDay(s.worldTimeSec))
    // Snap on the first sync so a save loaded at night doesn't fade in from day.
    this.darknessShown ??= this.darknessGoal
    this.cooking.clear()
    this.work = STATIONS.map((def, i) => {
      const st = s.stations[def.id]
      const prev = this.levels.get(def.id)
      if (prev === 0 && st.level > 0) this.cheerSec = CHEER_SEC
      this.levels.set(def.id, st.level)
      return { x: slotX(i) + SLOT.w / 2, cooking: st.cooking !== null, ready: st.readyFor !== null, hasChef: st.hasChef }
    })
    this.vendorGoal = Math.min(VENDOR_MAX_X, Math.max(VENDOR_MIN_X, vendorTarget(this.work) ?? VENDOR_HOME))
    this.queueLen = s.queue.length
    if (this.hasWaiter === false && s.hasWaiter) this.auntieCheerSec = CHEER_SEC
    this.hasWaiter = s.hasWaiter
    this.auntie.visible = s.hasWaiter
    const cookGoal = cookTarget(this.work)
    const cookClamped = cookGoal === null ? null : Math.min(VENDOR_MAX_X, Math.max(VENDOR_MIN_X, cookGoal))
    // She arrives with the first chef: start at her station, with a cheer, unless this is a loaded save.
    if (this.cookGoal === null && cookClamped !== null) {
      this.cookX = cookClamped
      if (this.cookSeen) this.cookCheerSec = CHEER_SEC
    }
    this.cookSeen = true
    this.cookGoal = cookClamped
    this.cook.visible = cookClamped !== null
    for (const def of STATIONS) {
      const st = s.stations[def.id]
      const v = this.stations.get(def.id)!
      const locked = st.level === 0
      const progress = st.cooking ? 1 - st.cooking.remainingSec / cookSec(def, st.level) : st.readyFor !== null ? 1 : 0
      if (st.cooking) this.cooking.add(def.id)

      v.lock.visible = locked
      v.chef.visible = st.hasChef
      v.check.visible = st.readyFor !== null
      const sprite = DISH[dishFor(this.locationIndex, def.id).id]
      v.dish.context = locked ? silhouette(sprite, 0x4a2a1a) : this.dishContext(def.id)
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
      const angry = this.walkedOut.delete(id)
      this.leavers.push({ view, dir: view.root.x < this.f.artW / 2 ? -1 : 1, age: 0, angry })
    }
    const ready = new Set<number>()
    const onStove = new Set<number>()
    for (const def of STATIONS) {
      const st = s.stations[def.id]
      if (st.readyFor !== null) ready.add(st.readyFor)
      if (st.cooking) onStove.add(st.cooking.customerId)
    }
    s.queue.forEach((c, place) => {
      let view = this.customers.get(c.id)
      const slot = queueSlotArt(place, this.f)
      if (!view) {
        // Walk in along the aisle between the rows, then step up into the line.
        view = this.makeCustomer(c)
        const fromRight = hash(c.id) % 2 === 0
        const aisle = aisleY(this.f)
        view.root.position.set(fromRight ? this.f.artW + OFFSCREEN : -OFFSCREEN, aisle)
        // Pace the walk so they reach their place just as the game lets them order.
        const path = [{ x: slot.x, y: aisle }, slot]
        // The short step up into line takes at least MIN_MOVE_SEC; the aisle leg gets the rest.
        const stepUp = Math.max(MIN_MOVE_SEC, Math.abs(slot.y - aisle) / WALK_SPEED)
        const aisleSec = Math.max(0.1, c.walkInSec - stepUp)
        view.speed = c.walkInSec > 0 ? Math.max(WALK_SPEED, Math.abs(slot.x - view.root.x) / aisleSec) : WALK_SPEED
        this.walk(view, path)
        this.customers.set(c.id, view)
      }
      view.feeling = queueFeeling(c.waitedSec, ready.has(c.id), c.archetype)
      const cooking = onStove.has(c.id) || ready.has(c.id)
      if (cooking !== view.cooking) {
        view.cooking = cooking
        view.orderBubble.context = bubbleContext(cooking ? C.gold : C.bubbleRing)
      }
      this.drawPatience(view, c.waitedSec)
      const goal = view.path.at(-1) ?? view.to
      if (goal.x !== slot.x || goal.y !== slot.y) {
        if (c.walkInSec <= 0) view.speed = WALK_SPEED
        this.walk(view, [slot])
      }
    })
    this.syncVisitor(s)
    this.people.children.sort((a, b) => a.y - b.y)
  }

  /** Brings the visitor in when one arrives and sends them off when they go. */
  private syncVisitor(s: GameState): void {
    this.boosted = Object.keys(s.boosts).length > 0
    const want = s.visitor?.boost ?? null
    const v = this.visitor
    if (v && !v.leaving && v.boost !== want) {
      // Gone (claimed, dismissed, or tired of waiting): walk off to the right.
      v.leaving = true
      v.emote.visible = false
      v.root.eventMode = 'none'
      this.visitorLeg(v, this.f.artW + OFFSCREEN)
    }
    if (want && (!this.visitor || this.visitor.leaving)) {
      if (this.visitor) this.visitor.root.destroy({ children: true })
      this.visitor = this.makeVisitor(want)
    }
  }

  private makeVisitor(boost: BoostId): VisitorView {
    const look = visitorLook(boost)
    const root = new Container()
    const shadow = new Graphics().rect(-7, -1, 14, 2).fill({ color: INK, alpha: 0.25 })
    const body = new Graphics()
    // Feet on the root's y; the prop is drawn into the sheet.
    const sheet = SHEET_CUSTOMERS[look.sheet]
    body.position.set(-sheet.cell / 2, -sheet.footRow)
    const emote = new Container()
    const bubble = new Graphics(spriteContext('emote-bubble', EMOTE_BUBBLE))
    const icon = new Graphics(spriteContext('emote:excl', EMOTES.excl.icon))
    emote.addChild(bubble, icon)
    emote.scale.set(EMOTE_DRAW)
    emote.position.set(-8, -48)
    root.addChild(shadow, body, emote)
    const spot = visitorSpotArt(this.f)
    root.position.set(this.f.artW + OFFSCREEN, spot.y)
    root.eventMode = 'static'
    root.cursor = 'pointer'
    // Generous target: the whole figure plus the bubble.
    root.hitArea = { contains: (x: number, y: number) => x >= -14 && x < 14 && y >= -46 && y < 3 }
    root.on('pointertap', () => this.onVisitorTap())
    this.people.addChild(root)
    const v: VisitorView = { root, body, emote, boost, fromX: root.x, toX: root.x, t: 1, dur: 1, leaving: false, clock: 0, key: '' }
    this.visitorLeg(v, spot.x)
    return v
  }

  private visitorLeg(v: VisitorView, toX: number): void {
    v.fromX = v.root.x
    v.toX = toX
    v.t = 0
    v.dur = Math.max(MIN_MOVE_SEC, Math.abs(toX - v.fromX) / WALK_SPEED)
  }

  private updateVisitor(dtSec: number): void {
    const v = this.visitor
    if (v) {
      v.clock += dtSec
      const walking = v.t < 1
      if (walking) {
        v.t = Math.min(1, v.t + dtSec / v.dur)
        v.root.x = Math.round(v.fromX + (v.toX - v.fromX) * v.t)
      }
      if (v.leaving && !walking) {
        v.root.destroy({ children: true })
        this.visitor = null
      } else {
        const id = visitorLook(v.boost).sheet
        const view: View = walking ? (v.toX < v.fromX ? 'left' : 'right') : 'front'
        const sf = sheetFrameIndex(id, view, walking ? 'walk' : 'idle', v.clock)
        const key = `sheet:${id}:${view}:${sf}`
        if (key !== v.key) {
          v.key = key
          v.body.context = spriteContext(key, sheetSprite(id, view, sf), SHEET_CUSTOMERS[id].palette)
        }
        v.emote.visible = !walking && !v.leaving
        v.emote.y = -48 - (Math.floor(this.clock * 3) % 2)
      }
    }
    // A slow warm pulse over the cart while a boost runs.
    this.boostGlow.alpha = this.boosted ? 0.18 + 0.1 * Math.sin(this.clock * 3) : 0
  }

  /** Starts walking from where they stand through the given waypoints. */
  private walk(v: CustomerView, points: { x: number; y: number }[]): void {
    v.path = points.slice(1)
    this.startLeg(v, points[0])
  }

  private startLeg(v: CustomerView, to: { x: number; y: number }): void {
    v.from = { x: v.root.x, y: v.root.y }
    v.to = to
    v.t = 0
    v.dur = Math.max(MIN_MOVE_SEC, Math.hypot(to.x - v.from.x, to.y - v.from.y) / v.speed)
    v.facing = facingFor(to.x - v.from.x, to.y - v.from.y)
  }

  /** Patience bar over the order bubble; hidden while their dish is on the way. */
  private drawPatience(v: CustomerView, waitedSec: number): void {
    v.patience.visible = !v.cooking
    if (v.cooking) return
    const left = patienceLeft(waitedSec, this.patienceMax)
    const tone = patienceTone(left)
    const fill = Math.ceil(14 * left)
    const key = `${fill}:${tone}`
    if (key === v.patienceKey) return
    v.patienceKey = key
    v.patienceTone = tone
    const color = tone === 'ok' ? C.patienceOk : tone === 'low' ? C.gold : C.red
    v.patience.clear().rect(0, 0, 16, 4).fill(INK).rect(1, 1, 14, 2).fill(C.coal)
    if (fill > 0) v.patience.rect(1, 1, fill, 2).fill(color).rect(1, 1, fill, 1).fill({ color: 0xffffff, alpha: 0.35 })
  }

  private makeCustomer(c: Customer): CustomerView {
    const order = c.stationId
    const seed = c.appearanceSeed
    const look = archetypeLook(c.archetype, seed, c.character)
    const root = new Container()
    const shadow = new Graphics().rect(-7, -1, 14, 2).fill({ color: INK, alpha: 0.25 }).rect(-5, 1, 10, 1).fill({ color: INK, alpha: 0.18 })
    const body = new Graphics()
    const sheet = look.sheet ? SHEET_CUSTOMERS[look.sheet] : null
    // Feet on the root's y either way; a sheet cell is wider than a code-drawn customer.
    if (sheet) body.position.set(-sheet.cell / 2, -sheet.footRow)
    else body.position.set(-12, -31)
    body.scale.set(CHAR_SCALE)
    const rim = new Graphics()
    rim.position.copyFrom(body.position)
    rim.scale.set(CHAR_SCALE)
    rim.blendMode = 'add'
    const orderBox = new Container()
    const bubble = new Graphics(bubbleContext())
    bubble.scale.set(EMOTE_DRAW)
    bubble.position.set(-9, -51)
    const dish = new Graphics(this.dishContext(order))
    // Centred on the bubble's cream middle (12, 10 in bubble pixels).
    dish.position.set(-6, -49.5)
    const patience = new Graphics()
    patience.position.set(-8, -56)
    orderBox.addChild(bubble, dish, patience)
    orderBox.eventMode = 'static'
    orderBox.cursor = 'pointer'
    // Generous target: the bubble and bar, out to the neighbours' bubbles and down over the head.
    orderBox.hitArea = new Rectangle(-12, -57, 24, 34)
    orderBox.on('pointertap', () => this.onCustomerTap(c.id))
    const emote = new Container()
    const emoteBubble = new Graphics(spriteContext('emote-bubble', EMOTE_BUBBLE))
    const emoteIcon = new Graphics()
    emote.addChild(emoteBubble, emoteIcon)
    emote.scale.set(EMOTE_DRAW)
    // Sits on top of the hair, just under the order bubble.
    emote.position.set(-8, -33)
    emote.visible = false
    root.addChild(shadow, body, rim)
    let child: ChildView | null = null
    if (look.child) {
      // Half a step in front of the parent and off to one side, so both read.
      const side = seed % 2 ? 1 : -1
      const kid = new Container()
      kid.position.set(side * 8, 3)
      const kidShadow = new Graphics().rect(-5, -1, 10, 2).fill({ color: INK, alpha: 0.25 })
      const kidBody = new Graphics()
      kidBody.position.set(-8, -CHILD_H + 1)
      const kidRim = new Graphics()
      kidRim.position.copyFrom(kidBody.position)
      kidRim.blendMode = 'add'
      kid.addChild(kidShadow, kidBody, kidRim)
      root.addChild(kid)
      child = { body: kidBody, rim: kidRim, ...look.child, anim: 'idle', clock: 0, key: '', rimKey: '' }
    }
    root.addChild(orderBox, emote)
    this.people.addChild(root)
    return {
      root,
      body,
      rim,
      rimKey: '',
      order: orderBox,
      orderBubble: bubble,
      patience,
      patienceKey: '',
      patienceTone: 'ok',
      cooking: false,
      emote,
      emoteBubble,
      emoteIcon,
      archetype: c.archetype,
      outfit: look.outfit,
      hair: look.hair,
      gear: look.gear,
      sheet: look.sheet,
      child,
      seed,
      from: { x: 0, y: 0 },
      to: { x: Number.NaN, y: Number.NaN },
      path: [],
      t: 1,
      dur: MIN_MOVE_SEC,
      speed: WALK_SPEED,
      facing: 'back',
      animClock: 0,
      anim: 'wait',
      blinkIn: blinkGap(seed, 0),
      blinks: 0,
      fidget: null,
      fidgetIn: fidgetGap(seed, 0, c.archetype),
      fidgets: 0,
      feeling: { mood: 'neutral', emote: null },
      key: '',
      emoteKey: null,
    }
  }

  /**
   * Facing the cart, a queuing customer waits and now and then plays a fidget
   * once through (scratch, stretch, peek, tap). Glancing sideways they just breathe.
   */
  private queueAnim(v: CustomerView, view: View, dtSec: number): Anim {
    if (view !== 'back') return 'idle'
    if (v.fidget) {
      // Done once the clock would wrap past its last frame.
      if (v.anim === v.fidget && v.animClock + dtSec >= ((v.sheet && sheetFidgetSec(v.sheet, v.fidget)) ?? fidgetSec(v.fidget))) {
        v.fidget = null
        v.fidgetIn = fidgetGap(v.seed, ++v.fidgets, v.archetype)
      }
    } else if ((v.fidgetIn -= dtSec) <= 0) v.fidget = pickFidget(v.seed, v.fidgets, v.feeling.mood, v.archetype, v.sheet ? drawnFidgets(v.sheet) : [])
    return v.fidget ?? 'wait'
  }

  /** Shows one frame of a customer's animation, plus their emote. */
  private pose(v: CustomerView, view: View, anim: Anim, mood: Mood, emote: Emote | null, dtSec: number): void {
    if (anim !== v.anim) {
      v.anim = anim
      v.animClock = 0
    }
    v.animClock += dtSec
    const frame = Math.floor(v.animClock * ANIM_FPS[anim]) % frameCount(view, anim)
    v.blinkIn -= dtSec
    if (v.blinkIn <= -BLINK_SEC) v.blinkIn = blinkGap(v.seed, ++v.blinks)
    const blink = v.blinkIn <= 0
    let sprite: () => Sprite
    let shape: string
    if (v.sheet) {
      // A sheet character walks and plays the fidgets drawn for it; anything else shows its standing frame.
      const id = v.sheet
      const sf = sheetFrameIndex(id, view, anim, v.animClock)
      const fidget = anim === v.fidget && view === 'back' ? sheetFidgetFrame(id, v.fidget, v.animClock) : null
      shape = fidget ? `sheet:${fidget.key}` : `sheet:${id}:${view}:${sf}`
      sprite = () => fidget?.sprite ?? sheetSprite(id, view, sf)
      if (shape !== v.key) {
        v.key = shape
        v.body.context = spriteContext(shape, sprite(), fidget?.palette ?? SHEET_CUSTOMERS[id].palette)
      }
      v.body.y = v.rim.y = -SHEET_CUSTOMERS[id].footRow
    } else {
      const spec = { view, anim, frame, mood, hair: v.hair, blink, gear: v.gear }
      sprite = () => customerFrame(spec)
      const key = `cust:${v.outfit}:${v.hair}:${v.gear}:${view}:${anim}:${frame}:${mood}:${blink ? 1 : 0}`
      if (key !== v.key) {
        v.key = key
        v.body.context = spriteContext(key, sprite(), CUSTOMER_OUTFITS[v.outfit])
      }
      v.body.y = v.rim.y = -31 - jumpRows(anim, frame)
      shape = `${v.hair}:${v.gear}:${view}:${anim}:${frame}:${mood}`
    }
    // The lit side follows where they stand relative to the cart.
    const dx = this.f.cartX + CART_W / 2 - v.root.x
    const side = Math.abs(dx) < RIM_SIDE_DEADZONE ? 0 : dx < 0 ? -1 : 1
    const rimKey = `rim:${side}:${shape}`
    if (rimKey !== v.rimKey) {
      v.rimKey = rimKey
      v.rim.context = spriteContext(rimKey, rimOf(sprite(), side), { [RIM_CHAR]: RIM_COLOR })
    }
    if (v.child) this.poseChild(v.child, view, anim, mood, blink, side, dtSec)
    if (emote !== v.emoteKey) {
      v.emoteKey = emote
      v.emote.visible = emote !== null
      if (emote) {
        v.emoteBubble.visible = EMOTES[emote].bubble
        v.emoteIcon.context = spriteContext(`emote:${emote}`, EMOTES[emote].icon)
        // The anger mark stays on for a long wait, so it sits small at the corner of the head, clear of the fidgets.
        v.emote.x = emote === 'anger' ? 3 : -8
        v.emote.scale.set(emote === 'anger' ? ANGER_DRAW : EMOTE_DRAW)
      }
    }
    v.emote.y = -33 - (Math.floor(this.clock * 3 + v.seed) % 2)
  }

  /** The kid copies the parent: walks when they walk, peeks when they peek, else just breathes. */
  private poseChild(k: ChildView, view: View, anim: Anim, mood: Mood, blink: boolean, side: -1 | 0 | 1, dtSec: number): void {
    const want: ChildAnim = anim === 'walk' ? 'walk' : anim === 'peek' ? 'peek' : 'idle'
    if (want !== k.anim) {
      k.anim = want
      k.clock = 0
    }
    k.clock += dtSec
    const frame = Math.floor(k.clock * CHILD_FPS[want]) % childFrameCount(want)
    // Kids smile unless the grown-up is fed up.
    const kidMood: Mood = mood === 'angry' || mood === 'bored' ? mood : 'happy'
    const spec = { view, anim: want, frame, mood: kidMood, hair: k.hair, blink }
    const key = `kid:${k.outfit}:${k.hair}:${view}:${want}:${frame}:${kidMood}:${blink ? 1 : 0}`
    if (key !== k.key) {
      k.key = key
      k.body.context = spriteContext(key, childFrame(spec), CHILD_OUTFITS[k.outfit])
    }
    const rimKey = `kidrim:${side}:${k.hair}:${view}:${want}:${frame}:${kidMood}`
    if (rimKey !== k.rimKey) {
      k.rimKey = rimKey
      k.rim.context = spriteContext(rimKey, rimOf(childFrame(spec), side), { [RIM_CHAR]: RIM_COLOR })
    }
  }

  private updateVendor(dtSec: number): void {
    this.serveSec = Math.max(0, this.serveSec - dtSec)
    this.cheerSec = Math.max(0, this.cheerSec - dtSec)
    this.excitedSec = Math.max(0, this.excitedSec - dtSec)
    const gap = this.vendorGoal - this.vendorX
    const moving = Math.abs(gap) > 0.5 && this.serveSec === 0 && this.cheerSec === 0
    if (moving) this.vendorX += Math.sign(gap) * Math.min(Math.abs(gap), VENDOR_SPEED * dtSec)
    const here = this.work.find((w) => !w.hasChef && w.cooking && Math.abs(Math.min(VENDOR_MAX_X, Math.max(VENDOR_MIN_X, w.x)) - this.vendorX) < 1)
    const look = vendorLook({
      moving,
      serveSec: this.serveSec,
      cheerSec: this.cheerSec,
      excitedSec: this.excitedSec,
      cooking: here !== undefined,
      queueEmpty: this.queueLen === 0,
      clock: this.clock,
    })
    if (look.anim !== this.vendorAnim) {
      this.vendorAnim = look.anim
      this.vendorClock = 0
    }
    this.vendorClock += dtSec
    const frame = Math.floor(this.vendorClock * VENDOR_FPS[look.anim]) % VENDOR_FRAMES
    const key = `vendor:${look.anim}:${frame}:${look.mood ?? ''}`
    if (key !== this.vendorKey) {
      this.vendorKey = key
      const s = vendorFrame({ anim: look.anim, frame, mood: look.mood })
      // Only what shows above the counter.
      this.vendorBody.context = spriteContext(key, { ...s, h: VENDOR_SHEET.counterRow, rows: s.rows.slice(0, VENDOR_SHEET.counterRow) })
    }
    this.vendor.x = Math.round(this.vendorX) - VENDOR_SHEET.w / 2
    const cooking = look.anim === 'cook'
    this.wok.visible = cooking
    if (cooking) {
      const side = this.vendorX > CART_W / 2 ? -1 : 1
      if (side !== this.wokSide) {
        this.wokSide = side
        this.vendorRig.scale.x = side
        this.vendorRig.x = side < 0 ? VENDOR_SHEET.w : 0
      }
      if (frame !== this.wokKey) {
        this.wokKey = frame
        const w = wokFrame(frame)
        this.wok.context = spriteContext(`wok:${frame}`, w.sprite)
        this.wok.y = w.y + VENDOR_SHEET.dy
      }
      this.emitSmoke(dtSec, frame)
    } else {
      this.smokeClock = 0
      if (this.wokSide !== 1) {
        this.wokSide = 1
        this.vendorRig.scale.x = 1
        this.vendorRig.x = 0
      }
    }
    if (look.emote !== this.vendorEmoteKey) {
      this.vendorEmoteKey = look.emote
      this.vendorEmote.visible = look.emote !== null
      if (look.emote) {
        this.vendorEmoteBubble.visible = EMOTES[look.emote].bubble
        this.vendorEmoteIcon.context = spriteContext(`emote:${look.emote}`, EMOTES[look.emote].icon)
      }
    }
    this.vendorEmote.y = -2 - (Math.floor(this.clock * 3) % 2)
  }

  private updateAuntie(dtSec: number): void {
    if (!this.auntie.visible) return
    this.auntieServeSec = Math.max(0, this.auntieServeSec - dtSec)
    this.auntieCheerSec = Math.max(0, this.auntieCheerSec - dtSec)
    const wokOut = this.wok.visible
    const target = auntieTarget({
      goal: this.auntieGoal,
      at: this.auntieX,
      vendorX: this.vendorX,
      gapLeft: wokOut && this.wokSide < 0 ? AUNTIE_WOK_GAP : AUNTIE_GAP,
      gapRight: wokOut && this.wokSide > 0 ? AUNTIE_WOK_GAP : AUNTIE_GAP,
      min: VENDOR_MIN_X,
      max: VENDOR_MAX_X,
    })
    const gap = target - this.auntieX
    const moving = Math.abs(gap) > 0.5 && this.auntieServeSec === 0 && this.auntieCheerSec === 0
    if (moving) this.auntieX += Math.sign(gap) * Math.min(Math.abs(gap), VENDOR_SPEED * dtSec)
    else if (this.auntiePending) {
      this.auntiePending = false
      this.auntieServeSec = SERVE_SEC
    } else if (this.auntieGoal !== AUNTIE_HOME && (this.auntieIdleSec += dtSec) >= AUNTIE_IDLE_SEC) this.auntieGoal = AUNTIE_HOME

    // Same rules as the vendor, minus cooking; her wave runs off-beat from theirs.
    const look = vendorLook({
      moving,
      serveSec: this.auntieServeSec,
      cheerSec: this.auntieCheerSec,
      excitedSec: 0,
      cooking: false,
      queueEmpty: this.queueLen === 0,
      clock: this.clock + 3,
    })
    if (look.anim !== this.auntieAnim) {
      this.auntieAnim = look.anim
      this.auntieClock = 0
    }
    this.auntieClock += dtSec
    const frame = Math.floor(this.auntieClock * VENDOR_FPS[look.anim]) % VENDOR_FRAMES
    const key = `auntie:${look.anim}:${frame}:${look.mood ?? ''}`
    if (key !== this.auntieKey) {
      this.auntieKey = key
      const s = vendorFrame({ anim: look.anim, frame, mood: look.mood, who: 'auntie' })
      this.auntieBody.context = spriteContext(key, { ...s, h: VENDOR_SHEET.counterRow, rows: s.rows.slice(0, VENDOR_SHEET.counterRow) })
    }
    this.auntie.x = Math.round(this.auntieX) - VENDOR_SHEET.w / 2
  }

  /** The cook: walks to a chef's station and stir-fries there while it cooks. */
  private updateCook(dtSec: number): void {
    if (!this.cook.visible || this.cookGoal === null) return
    this.cookCheerSec = Math.max(0, this.cookCheerSec - dtSec)
    const gap = this.cookGoal - this.cookX
    const moving = Math.abs(gap) > 0.5 && this.cookCheerSec === 0
    if (moving) this.cookX += Math.sign(gap) * Math.min(Math.abs(gap), VENDOR_SPEED * dtSec)
    const here = this.work.find((w) => w.hasChef && w.cooking && Math.abs(Math.min(VENDOR_MAX_X, Math.max(VENDOR_MIN_X, w.x)) - this.cookX) < 1)
    // Same rules as the vendor; her wave runs off-beat from theirs and the auntie's.
    const look = vendorLook({
      moving,
      serveSec: 0,
      cheerSec: this.cookCheerSec,
      excitedSec: 0,
      cooking: here !== undefined,
      queueEmpty: this.queueLen === 0,
      clock: this.clock + 1.5,
    })
    if (look.anim !== this.cookAnim) {
      this.cookAnim = look.anim
      this.cookClock = 0
    }
    this.cookClock += dtSec
    const frame = Math.floor(this.cookClock * VENDOR_FPS[look.anim]) % VENDOR_FRAMES
    const key = `cook:${look.anim}:${frame}`
    if (key !== this.cookKey) {
      this.cookKey = key
      const s = vendorFrame({ anim: look.anim, frame, mood: look.mood, who: 'cook' })
      this.cookBody.context = spriteContext(key, { ...s, h: VENDOR_SHEET.counterRow, rows: s.rows.slice(0, VENDOR_SHEET.counterRow) })
    }
    this.cook.x = Math.round(this.cookX) - VENDOR_SHEET.w / 2
    const cooking = look.anim === 'cook'
    this.cookWok.visible = cooking
    // The wok is held out toward the middle of the cart, like the vendor's.
    const side = cooking && this.cookX > CART_W / 2 ? -1 : 1
    if (side !== this.cookWokSide) {
      this.cookWokSide = side
      this.cookRig.scale.x = side
      this.cookRig.x = side < 0 ? VENDOR_SHEET.w : 0
    }
    if (cooking) {
      if (frame !== this.cookWokKey) {
        this.cookWokKey = frame
        const w = wokFrame(frame)
        this.cookWok.context = spriteContext(`wok:${frame}`, w.sprite)
        this.cookWok.y = w.y + VENDOR_SHEET.dy
      }
      this.emitSmoke(dtSec, frame, 'cook')
    } else this.cookSmokeClock = 0
  }

  /** Puffs of smoke off the wok, rising from its rim. */
  private emitSmoke(dtSec: number, frame: number, who: 'vendor' | 'cook' = 'vendor'): void {
    const cook = who === 'cook'
    const body = cook ? this.cook : this.vendor
    const side = cook ? this.cookWokSide : this.wokSide
    let clock = (cook ? this.cookSmokeClock : this.smokeClock) + dtSec
    while (clock >= SMOKE_EVERY) {
      clock -= SMOKE_EVERY
      const r = hash(Math.floor(this.clock * 1000) + (cook ? 1597 : 977))
      const g = new Graphics()
      const wokCx = WOK_CX + VENDOR_SHEET.dx
      const wokX = side > 0 ? wokCx : VENDOR_SHEET.w - wokCx
      const x = this.f.cartX + body.x + wokX - 3 + (r % 7)
      const y = this.f.cartY + body.y + wokFrame(frame).rimY + VENDOR_SHEET.dy - 1
      g.position.set(x, y)
      this.fx.addChild(g)
      // Drift away from the cook's face.
      const puff: Puff = { g, age: 0, vx: side * (1 + ((r >>> 8) % 3)), size: 0, seed: r, x, y }
      this.drawPuff(puff, 1)
      this.puffs.push(puff)
    }
    if (cook) this.cookSmokeClock = clock
    else this.smokeClock = clock
  }

  /** Stepped pixel cloud of the given size, centred on the puff's position. */
  private drawPuff(p: Puff, size: number): void {
    p.size = size
    const g = p.g.clear()
    if (size === 1) g.rect(0, -1, 1, 1).fill(SMOKE).rect(-1, 0, 3, 1).fill(SMOKE).rect(0, 1, 1, 1).fill(SMOKE_SHADE)
    else if (size === 2) g.rect(-1, -2, 2, 1).fill(SMOKE).rect(-2, -1, 4, 2).fill(SMOKE).rect(-1, 1, 2, 1).fill(SMOKE_SHADE)
    else g.rect(-1, -3, 3, 1).fill(SMOKE).rect(-2, -2, 5, 3).fill(SMOKE).rect(-1, 1, 3, 1).fill(SMOKE_SHADE)
  }

  private updateSmoke(dtSec: number): void {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]
      p.age += dtSec
      const t = p.age / SMOKE_LIFE
      p.y -= 15 * dtSec
      p.x += (p.vx * 2 + Math.sin(p.age * 5 + p.seed) * 3) * dtSec
      // Drift and sway, drawn on whole pixels so the cloud stays crisp.
      p.g.position.set(Math.round(p.x), Math.round(p.y))
      const size = t < 0.25 ? 1 : t < 0.6 ? 2 : 3
      if (size !== p.size) this.drawPuff(p, size)
      p.g.alpha = 0.85 * Math.min(1, (1 - t) * 2.2)
      if (p.age >= SMOKE_LIFE) {
        p.g.destroy()
        this.puffs.splice(i, 1)
      }
    }
  }

  play(events: GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'dishReady') {
        this.pops.set(e.stationId, 0)
        this.excitedSec = EXCITED_SEC
      }
      if (e.type === 'customerLeft') this.walkedOut.add(e.customerId)
      if (e.type === 'cookStarted') this.burst(this.trayTop(e.stationId), 6, -40)
      if (e.type === 'served') {
        this.floatAmount(e.stationId, e.amount, e.marketCost)
        this.throwDish(e.stationId, e.customerId)
        if (this.hasWaiter) {
          // The auntie hands it over; the vendor keeps cooking.
          this.auntieGoal = this.work[STATIONS.findIndex((d) => d.id === e.stationId)].x
          this.auntiePending = true
          this.auntieIdleSec = 0
        } else if (!this.work.find((w, i) => STATIONS[i].id === e.stationId)?.hasChef) this.serveSec = SERVE_SEC
      }
    }
  }

  /** Shrinks a long shop name until it fits the board, never past its normal size. */
  private fitSign(): void {
    this.sign.scale.set(1)
    const room = SIGN_TEXT_W * this.f.px
    if (this.sign.width > room) this.sign.scale.set(room / this.sign.width)
  }

  /** A cart slot's tray in CSS pixels, for UI that points at it. */
  stationScreenRect(id: StationId): DOMRect {
    const i = STATIONS.findIndex((d) => d.id === id)
    const { px, cartX, cartY } = this.f
    return new DOMRect((cartX + slotX(i)) * px, (cartY + SLOT.trayY) * px, SLOT.w * px, 14 * px)
  }

  /** World point at the top-left of a station's dish sprite. */
  private trayTop(id: StationId): Point {
    const i = STATIONS.findIndex((d) => d.id === id)
    return { x: this.f.cartX + slotX(i) + 3, y: this.f.cartY + SLOT.trayY + 1 }
  }

  /** Where a customer catches their dish: just under the order bubble. */
  private catchPoint(v: CustomerView): Point {
    return { x: v.root.x - 6, y: v.root.y - 40 }
  }

  /** Pixel sparks thrown upward from a point, falling back under gravity. */
  private burst(at: Point, count: number, lift: number): void {
    for (let k = 0; k < count; k++) {
      const r = hash(Math.floor(this.clock * 1000) * 31 + k)
      const g = new Graphics().rect(0, 0, 1, 1).fill(SPARK_COLORS[r % SPARK_COLORS.length])
      const x = at.x + 2 + ((r >>> 4) % 9)
      g.position.set(x, at.y)
      this.fx.addChild(g)
      this.sparks.push({ g, age: 0, x, y: at.y, vx: ((r >>> 8) % 41) - 20, vy: lift - ((r >>> 16) % 20) })
    }
  }

  /** Sends a copy of the dish from the tray to the customer who ordered it. */
  private throwDish(id: StationId, customerId: number): void {
    const to = this.customers.get(customerId)
    if (!to) return
    const g = new Graphics(this.dishContext(id))
    const from = this.trayTop(id)
    g.position.set(from.x, from.y)
    this.fx.addChild(g)
    this.flights.push({ g, from, to, age: 0 })
  }

  private floatAmount(id: StationId, amount: Decimal, marketCost: Decimal): void {
    const i = STATIONS.findIndex((d) => d.id === id)
    const { px, cartX, cartY } = this.f
    const text = new CashText({
      fontFamily: PIXEL_FONT,
      fontSize: Math.round(8 * px),
      fill: C.gold,
      stroke: { color: INK, width: Math.round(1.4 * px) },
    })
    text.text = `+${this.formatFloat(amount)}`
    text.position.set((cartX + slotX(i) + SLOT.w / 2) * px, (cartY + SLOT.trayY - 4) * px)
    this.labels.addChild(text)
    this.floaters.push({ text, age: 0 })
    if (marketCost.gt(0)) {
      // A smaller, muted line under the net amount: what the market took off.
      const note = new CashText({
        fontFamily: THAI_FONT,
        fontSize: Math.round(6 * px),
        fill: MARKET_NOTE,
        stroke: { color: INK, width: Math.round(1.2 * px) },
      })
      note.text = this.marketLabel(this.formatFloat(marketCost))
      note.position.set(text.x, text.y + 8 * px)
      this.labels.addChild(note)
      this.floaters.push({ text: note, age: 0 })
    }
  }

  // ---------- animation ----------

  /** Advances animations by real time. */
  update(dtSec: number): void {
    this.clock += dtSec
    const { px } = this.f
    const step = Math.floor(this.clock * 8) % 2
    this.updateVendor(dtSec)
    this.updateAuntie(dtSec)
    this.updateCook(dtSec)
    this.updateVisitor(dtSec)

    for (const v of this.customers.values()) {
      v.order.y = v.cooking ? -(Math.floor(this.clock * 4 + v.seed) % 2) : 0
      if (!v.cooking) v.patience.alpha = v.patienceTone === 'critical' && Math.floor(this.clock * 6) % 2 ? 0.35 : 1
      if (v.t < 1) {
        v.t = Math.min(1, v.t + dtSec / v.dur)
        v.root.position.set(Math.round(v.from.x + (v.to.x - v.from.x) * v.t), Math.round(v.from.y + (v.to.y - v.from.y) * v.t))
        this.pose(v, v.facing, 'walk', v.feeling.mood, v.feeling.emote, dtSec)
        if (v.t >= 1 && v.path.length > 0) this.startLeg(v, v.path.shift()!)
        continue
      }
      // Sheet characters have no head turn, so a glance would flip the whole body sideways: they keep facing the cart.
      const view = v.sheet ? 'back' : queueView(this.clock, v.seed)
      this.pose(v, view, this.queueAnim(v, view, dtSec), v.feeling.mood, v.feeling.emote, dtSec)
    }

    for (let i = this.leavers.length - 1; i >= 0; i--) {
      const l = this.leavers[i]
      const v = l.view
      l.age += dtSec
      v.order.visible = false
      // Step out of the line into the aisle first, then walk off along it, so
      // the next person can move up without the two standing on one spot.
      const aisle = aisleY(this.f)
      const mood = l.angry ? 'angry' : 'happy'
      const emote = l.angry ? 'anger' : l.age < EAT_SEC ? (v.seed % 2 ? 'heart' : 'note') : null
      const dy = aisle - v.root.y
      if (dy !== 0) {
        const step = Math.sign(dy) * Math.min(Math.abs(dy), Math.max(1, Math.round(WALK_SPEED * dtSec)))
        v.root.y += step
        this.pose(v, dy > 0 ? 'front' : 'back', 'walk', mood, emote, dtSec)
      } else {
        v.root.x = Math.round(v.root.x + l.dir * WALK_SPEED * dtSec)
        this.pose(v, l.dir < 0 ? 'left' : 'right', 'walk', mood, emote, dtSec)
      }
      if (v.root.x < -OFFSCREEN || v.root.x > this.f.artW + OFFSCREEN) {
        v.root.destroy({ children: true })
        this.leavers.splice(i, 1)
      }
    }

    // Day/night tint; lanterns burn brighter as it gets dark.
    this.darknessShown = easeDarkness(this.darknessShown ?? this.darknessGoal, this.darknessGoal, dtSec)
    // Indoors the hall stays lit; only its windows to the sky go fully dark.
    const dark = this.darknessShown * (1 - this.theme.indoor)
    const look = nightLook(dark)
    this.night.alpha = look.overlayAlpha
    this.night.visible = look.overlayAlpha > 0.001
    const skyAlpha = 1 - (1 - NIGHT_ALPHA * this.darknessShown) / (1 - NIGHT_ALPHA * dark)
    this.skyNight.alpha = skyAlpha
    this.skyNight.visible = this.theme.indoor > 0 && skyAlpha > 0.001
    this.nightLit.alpha = look.overlayAlpha
    this.nightLit.visible = look.overlayAlpha > 0.001
    const views = [...this.customers.values(), ...this.leavers.map((l) => l.view)]
    for (const v of views) {
      // Sample at chest height so the tint matches the ground they stand in.
      const light = lightAt(v.root.x, v.root.y - 14, this.lights)
      v.body.tint = characterTint(light, dark)
      v.rim.alpha = Math.min(1, dark * light * 1.6)
      v.rim.visible = v.rim.alpha > 0.02
      if (v.child) {
        v.child.body.tint = v.body.tint
        v.child.rim.alpha = v.rim.alpha
        v.child.rim.visible = v.rim.visible
      }
    }

    // Lantern glow flicker.
    const gl = this.glow.clear()
    const { glowSpots, glowColor, bulbColor } = this.theme
    // The title screen turns the cart's bulbs up, eased in and out, and lets them stutter now and then.
    this.titleGlow += ((this.titleOn ? 1 : 0) - this.titleGlow) * Math.min(1, dtSec * 4)
    glowSpots.forEach(({ x, y }, i) => {
      const stutter = this.titleOn && hash(Math.floor(this.clock * 6) * 7 + i) % 17 === 0 ? 0.45 : 1
      const a = (0.14 + 0.06 * Math.sin(this.clock * 3 + i * 1.7)) * look.glowBoost * (1 + 1.1 * this.titleGlow) * stutter
      // A stepped pixel disc around the bulb.
      for (const [w, h] of [[9, 3], [7, 5], [5, 7], [3, 9]]) gl.rect(x - (w - 1) / 2, y - (h - 1) / 2, w, h).fill({ color: glowColor, alpha: a })
      // The filament itself sits above the night tint, so it stays full-bright.
      if (look.overlayAlpha > 0) gl.rect(x, y - 1, 1, 2).fill({ color: bulbColor, alpha: look.overlayAlpha })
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
    this.updateSmoke(dtSec)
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

    // A tap press wins over the ready pop on the same frame.
    for (const [id, age] of this.squishes) {
      const next = age + dtSec
      const sc = squash(next)
      this.stations.get(id)!.root.scale.set(sc.x, sc.y)
      if (next >= SQUASH_SEC) this.squishes.delete(id)
      else this.squishes.set(id, next)
    }

    for (let i = this.flights.length - 1; i >= 0; i--) {
      const fl = this.flights[i]
      fl.age += dtSec
      // The customer can be cleared mid-flight (e.g. moving the shop); drop the dish with them.
      if (fl.to.root.destroyed) {
        fl.g.destroy()
        this.flights.splice(i, 1)
        continue
      }
      const to = this.catchPoint(fl.to)
      const p = arcPoint(fl.from, to, fl.age / FLIGHT_SEC)
      fl.g.position.set(Math.round(p.x), Math.round(p.y))
      if (fl.age >= FLIGHT_SEC) {
        fl.g.destroy()
        this.flights.splice(i, 1)
        this.burst(to, 4, -30)
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]
      sp.age += dtSec
      sp.vy += SPARK_GRAVITY * dtSec
      sp.x += sp.vx * dtSec
      sp.y += sp.vy * dtSec
      sp.g.position.set(Math.round(sp.x), Math.round(sp.y))
      sp.g.alpha = 1 - sp.age / SPARK_LIFE
      if (sp.age >= SPARK_LIFE) {
        sp.g.destroy()
        this.sparks.splice(i, 1)
      }
    }
  }
}
