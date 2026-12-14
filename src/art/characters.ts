/**
 * Animated 24×32 characters in a 16-bit style, on the same pixel grid as the
 * scene: chunky chibi proportions, a one-pixel ink outline and two-tone
 * shading lit from the top-left. Heads, torsos, legs and arms are drawn
 * procedurally, then outlined; faces are small hand-drawn patches per mood.
 * Pure data and string maps: no Pixi or DOM imports.
 */
import type { Palette, Sprite } from './pixels'

export const CHAR_W = 24
export const CHAR_H = 32
/** Art pixels per character pixel: characters share the scene's grid. */
export const CHAR_SCALE = 1

export type View = 'front' | 'back' | 'left' | 'right'
export type Anim = 'idle' | 'walk' | 'wait' | 'eat'
export type Mood = 'neutral' | 'happy' | 'bored' | 'angry' | 'excited'

export const VIEWS: readonly View[] = ['front', 'right', 'back', 'left']
export const ANIMS: readonly Anim[] = ['idle', 'walk', 'wait', 'eat']
export const MOODS: readonly Mood[] = ['neutral', 'happy', 'excited', 'bored', 'angry']

/** Frames per second each animation is designed for. */
export const ANIM_FPS: Record<Anim, number> = { idle: 4, walk: 10, wait: 3, eat: 5 }

export function frameCount(view: View, anim: Anim): number {
  if (anim === 'walk') return view === 'left' || view === 'right' ? 8 : 4
  return 4
}

// ---------- grid helpers ----------

type Grid = string[][]
type Mask = (x: number, y: number) => boolean

function blank(w = CHAR_W, h = CHAR_H): Grid {
  return Array.from({ length: h }, () => Array<string>(w).fill('.'))
}

/** Copies the opaque pixels of `rows` onto `g` with its top-left at (x, y). */
function stamp(g: Grid, rows: readonly string[], x: number, y: number): void {
  rows.forEach((row, ry) => {
    const gy = y + ry
    if (gy < 0 || gy >= g.length) return
    for (let rx = 0; rx < row.length; rx++) {
      const gx = x + rx
      if (row[rx] !== '.' && gx >= 0 && gx < g[0].length) g[gy][gx] = row[rx]
    }
  })
}

/** Rings every opaque pixel with ink where the neighbour is empty. */
function outline(g: Grid): Grid {
  const out = g.map((r) => [...r])
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      if (g[y][x] !== '.') continue
      const near = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]]
      if (near.some((c) => c !== undefined && c !== '.' && c !== 'k')) out[y][x] = 'k'
    }
  }
  return out
}

function rows(g: Grid): string[] {
  return g.map((r) => r.join(''))
}

function flipRows(r: readonly string[]): string[] {
  return r.map((row) => [...row].reverse().join(''))
}

/** Draws into a fresh grid, outlines it and stamps it onto `g`: one inked part. */
function part(g: Grid, draw: (p: Grid) => void, dx = 0, dy = 0): void {
  const p = blank(g[0].length, g.length)
  draw(p)
  stamp(g, rows(outline(p)), dx, dy)
}

const ellipse =
  (cx: number, cy: number, rx: number, ry: number): Mask =>
  (x, y) =>
    ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1

/** Inclusive pixel rectangle. */
const box =
  (x0: number, y0: number, x1: number, y1: number): Mask =>
  (x, y) =>
    x >= x0 && x <= x1 && y >= y0 && y <= y1

const both =
  (...ms: Mask[]): Mask =>
  (x, y) =>
    ms.every((m) => m(x, y))

const any =
  (...ms: Mask[]): Mask =>
  (x, y) =>
    ms.some((m) => m(x, y))

/**
 * Fills a mask, lit from the top-left: a one-pixel rim on the right and bottom
 * takes `shade`, a one-pixel rim on the upper left takes `hi`.
 */
function fill(g: Grid, m: Mask, base: string, shade?: string, hi?: string): void {
  for (let y = 0; y < g.length; y++) {
    for (let x = 0; x < g[0].length; x++) {
      if (!m(x, y)) continue
      let c = base
      if (shade && (!m(x + 1, y) || !m(x, y + 1))) c = shade
      else if (hi && (!m(x - 1, y) || !m(x, y - 1)) && m(x + 2, y + 2)) c = hi
      g[y][x] = c
    }
  }
}

/** Two-pixel limb from (x0, y0) to (x1, y1); the right column in shade so it reads as round. */
function limb(g: Grid, x0: number, y0: number, x1: number, y1: number, color: (t: number) => string, shade: (t: number) => string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n)
    const y = Math.round(y0 + ((y1 - y0) * i) / n)
    if (g[y]?.[x] !== undefined) g[y][x] = color(i / n)
    if (g[y]?.[x + 1] !== undefined) g[y][x + 1] = shade(i / n)
  }
}

/** A small round hand centred on (x, y): two by two, lower right in shade. */
function hand(g: Grid, x: number, y: number): void {
  for (const [dx, dy, c] of [[0, 0, 's'], [1, 0, 's'], [0, 1, 's'], [1, 1, 'S']] as const)
    if (g[y + dy]?.[x + dx] !== undefined) g[y + dy][x + dx] = c
}

// ---------- heads (rows 0–17) ----------

/** Neck under the chin, added after the outline so it joins the collar without a seam. */
function neck(g: Grid, x0: number): Grid {
  for (let y = 15; y < HEAD_H; y++) for (let x = x0; x <= x0 + 3; x++) if ('.k'.includes(g[y][x]) && (y > 15 || g[y][x] === '.')) g[y][x] = 'S'
  return g
}

const HEAD_H = 18

/** Bottom edge of the fringe per column, front view. Face shows below it. */
const BANG_FRONT: Record<number, number> = Object.fromEntries(
  [13, 11, 8, 7, 8, 7, 6, 6, 7, 8, 7, 8, 11, 13].map((y, i) => [i + 5, y]),
)

/** Facing left: fringe over the forehead, then the side of the head is hair. */
const BANG_SIDE: Record<number, number> = Object.fromEntries(
  [8, 7, 6, 7, 7, 6, 7, 8, 10, 13, 16, 16, 16, 16].map((y, i) => [i + 3, y]),
)

const HAIR_FRONT = both(ellipse(12, 8.5, 8.2, 7.6), (_, y) => y <= 14)
const HAIR_BACK = both(ellipse(12, 8.5, 8.2, 7.6), (_, y) => y <= 15)
const HAIR_SIDE = both(ellipse(13, 8.5, 8, 7.6), (_, y) => y <= 15)
const FACE_FRONT = ellipse(12, 11, 6.9, 6.2)
const FACE_SIDE = ellipse(10, 11, 6.6, 6.2)

/** Shine on the hair: a short arc near the crown, upper left. */
function hairShine(g: Grid, cx: number): void {
  for (const [x, y] of [[cx - 5, 5], [cx - 4, 4], [cx - 3, 3], [cx - 2, 3]]) if (g[y][x] === 'h') g[y][x] = 'j'
}

/** Skin directly under hair is in its shadow. */
function hairShadow(g: Grid): void {
  for (let y = 1; y < g.length; y++)
    for (let x = 0; x < g[0].length; x++) if (g[y][x] === 's' && 'hHj'.includes(g[y - 1][x])) g[y][x] = 'S'
}

function headFront(): Grid {
  const g = blank(CHAR_W, HEAD_H)
  fill(g, HAIR_FRONT, 'h', 'H')
  hairShine(g, 12)
  fill(g, both(FACE_FRONT, (x, y) => y >= (BANG_FRONT[x] ?? 99)), 's', 'S')
  hairShadow(g)
  return neck(outline(g), 10)
}

function headBack(): Grid {
  const g = blank(CHAR_W, HEAD_H)
  fill(g, HAIR_BACK, 'h', 'H')
  hairShine(g, 12)
  // Strands at the nape.
  for (const x of [7, 10, 13, 16]) for (let y = 12; y <= 15; y++) if (g[y][x] === 'h') g[y][x] = 'H'
  return neck(outline(g), 10)
}

/** Facing left. */
function headSide(): Grid {
  const g = blank(CHAR_W, HEAD_H)
  fill(g, HAIR_SIDE, 'h', 'H')
  hairShine(g, 13)
  fill(g, both(FACE_SIDE, (x, y) => y >= (BANG_SIDE[x] ?? 99)), 's', 'S')
  // Nose.
  g[12][3] = 's'
  hairShadow(g)
  // Ear over the hair.
  g[11][14] = g[12][14] = 's'
  g[11][15] = g[12][15] = 'S'
  return neck(outline(g), 9)
}

// ---------- faces ----------

interface Face {
  /** 2×3 eye patch, stamped at both eyes. */
  eye: readonly string[]
  /** Mirror the eye for the right side (for slanted brows). */
  mirror?: boolean
  /** 4×2 mouth patch, centred. */
  mouth: readonly string[]
  blush?: boolean
}

const FACES: Record<Mood, Face> = {
  neutral: { eye: ['kk', 'wi', 'ii'], mouth: ['....', '.kk.'] },
  happy: { eye: ['..', 'kk', 'k.'], mirror: true, mouth: ['kkkk', '.RR.'], blush: true },
  excited: { eye: ['kk', 'wi', 'wi'], mouth: ['kRRk', '.kk.'], blush: true },
  bored: { eye: ['..', 'kk', 'ii'], mouth: ['....', 'kkk.'] },
  angry: { eye: ['k.', 'kk', 'wi'], mirror: true, mouth: ['.kk.', 'k..k'] },
}
const BLINK: Face['eye'] = ['..', '..', 'kk']
const CHEW: Face['mouth'][] = [['.kk.', '.kk.'], ['....', 'kRRk']]
/** Side mouths, 2×2, facing left. */
const SIDE_MOUTH: Record<Mood, readonly string[]> = {
  neutral: ['..', 'k.'],
  happy: ['kk', 'R.'],
  excited: ['kk', 'R.'],
  bored: ['..', '.k'],
  angry: ['k.', '.k'],
}

const EYE_Y = 9
const MOUTH_Y = 13

function faceFront(g: Grid, mood: Mood, blink: boolean, chew: number | null): void {
  const f = FACES[mood]
  const eye = blink ? BLINK : f.eye
  stamp(g, eye, 8, EYE_Y)
  stamp(g, f.mirror && !blink ? flipRows(eye) : eye, 14, EYE_Y)
  stamp(g, chew === null ? f.mouth : CHEW[chew % 2], 10, MOUTH_Y)
  if (f.blush) for (const x of [6, 7, 16, 17]) g[EYE_Y + 3][x] = 'c'
}

/** Side face, facing left. */
function faceSide(g: Grid, mood: Mood, blink: boolean): void {
  const f = FACES[mood]
  stamp(g, flipRows(blink ? BLINK : f.eye), 5, EYE_Y)
  stamp(g, SIDE_MOUTH[mood], 4, MOUTH_Y)
  if (f.blush) g[EYE_Y + 3][7] = g[EYE_Y + 3][8] = 'c'
}

// ---------- torsos (rows 16–26) ----------

/** Shirt, front or back: rounded shoulders, square hem. */
const SHIRT = (x: number, y: number): boolean => {
  if (y < 16 || y > 22) return false
  const half = y === 16 ? 4 : 5
  return Math.abs(x + 0.5 - 12) <= half
}
const SHORTS_FRONT = any(box(7, 23, 16, 24), box(7, 25, 11, 25), box(12, 25, 16, 25))

function torsoFront(g: Grid, view: 'front' | 'back'): void {
  part(g, (p) => {
    fill(p, SHIRT, 'x', 'X', 'z')
    if (view === 'front') {
      // Collar and backpack straps.
      for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17]]) p[y][x] = y === 16 ? 'S' : 's'
      for (let y = 17; y <= 22; y++) {
        p[y][8] = 'u'
        p[y][15] = 'U'
      }
    } else {
      // Backpack: body with a flap and a buckle.
      fill(p, any(box(8, 17, 15, 22), box(9, 16, 14, 16)), 'u', 'U')
      for (let x = 8; x <= 15; x++) p[19][x] = 'k'
      p[20][11] = p[20][12] = 'e'
    }
    fill(p, SHORTS_FRONT, 'v', 'V')
  })
}

/** Facing left; the near arm is added separately. */
function torsoSide(g: Grid): void {
  // Backpack sits behind the body.
  part(g, (p) => fill(p, any(box(14, 17, 17, 22), box(15, 16, 16, 16)), 'u', 'U'))
  part(g, (p) => {
    fill(p, any(box(8, 17, 14, 22), box(9, 16, 13, 16)), 'x', 'X', 'z')
    fill(p, any(box(8, 23, 14, 24), box(9, 25, 13, 25)), 'v', 'V')
    // Strap over the shoulder.
    for (let y = 16; y <= 20; y++) p[y][13] = 'u'
  })
}

// ---------- legs (rows 25–31) ----------

type FrontLegs = 'stand' | 'liftL' | 'liftR'

function legFront(g: Grid, x: number, lift: number, shoeX: number): void {
  part(g, (p) => {
    fill(p, box(x, 26, x + 2, 28 - lift), 's', 'S')
    const y = 29 - lift
    fill(p, box(shoeX, y, shoeX + 3, y), 'w', 'p')
    for (let sx = shoeX; sx <= shoeX + 3; sx++) p[y + 1][sx] = 'E'
  })
}

function legsFront(g: Grid, pose: FrontLegs): void {
  legFront(g, 8, pose === 'liftL' ? 1 : 0, 7)
  legFront(g, 13, pose === 'liftR' ? 1 : 0, 13)
}

interface Foot {
  dx: number
  lift: number
}

/** Side legs (facing left): far leg in shade, near leg on top. */
function legsSide(g: Grid, near: Foot, far: Foot): void {
  const leg = (hipX: number, foot: Foot, shade: boolean) =>
    part(g, (p) => {
      const ankleY = 28 - foot.lift
      const fx = hipX + foot.dx
      limb(p, hipX, 25, fx, ankleY, () => (shade ? 'S' : 's'), () => (shade ? 'd' : 'S'))
      for (let x = fx - 1; x <= fx + 2; x++) {
        p[ankleY + 1][x] = shade ? 'p' : 'w'
        p[ankleY + 2][x] = shade ? 'E' : 'e'
      }
    })
  leg(12, far, true)
  leg(10, near, false)
}

// ---------- arms ----------

/** Front-view arm hanging at the side; dy lifts the hand. */
function armFront(g: Grid, x: number, dy: number): void {
  part(g, (p) => {
    limb(p, x, 17, x, 21 - dy, (t) => (t < 0.5 ? 'x' : 's'), (t) => (t < 0.5 ? 'X' : 'S'))
    hand(p, x, 22 - dy)
  })
}

/** Forearms folded in, for holding a bowl. */
function armsHold(g: Grid): void {
  for (const [sx, ex] of [[4, 8], [18, 14]] as const)
    part(g, (p) => {
      limb(p, sx, 17, sx, 19, () => 'x', () => 'X')
      fill(p, box(Math.min(sx, ex), 20, Math.max(sx, ex) + 1, 21), 's', 'S')
    })
}

/** Near arm for the side view: swing -1 forward, 0 down, 1 back. */
function armSide(g: Grid, swing: number): void {
  part(g, (p) => {
    const hx = 10 + swing * 2
    limb(p, 10, 17, hx, 21, (t) => (t < 0.4 ? 'x' : 's'), (t) => (t < 0.4 ? 'X' : 'S'))
    hand(p, hx, 22)
  })
}

// ---------- props ----------

const BOWL = [
  '..kkkkkkkk..',
  '.kmomgmmomk.',
  'kkkkkkkkkkkk',
  'kwrwwrwwrwPk',
  '.kwwwwwwwPk.',
  '..kkkkkkkk..',
]

// ---------- poses ----------

interface Pose {
  /** Upper body offset in rows: +1 down. */
  bob: number
  headDx: number
  blink: boolean
  front: FrontLegs
  near: Foot
  far: Foot
  swing: number
  /** Front arms: lift of the left and right hand. */
  arms: [number, number]
  /** Eat: bowl height above the default (0 = chest, 1 = at mouth). */
  bowl?: number
  chew?: number
}

const STAND: Pose = {
  bob: 0,
  headDx: 0,
  blink: false,
  front: 'stand',
  near: { dx: -1, lift: 0 },
  far: { dx: 1, lift: 0 },
  swing: 0,
  arms: [0, 0],
}

const GAIT: [Foot, Foot, number, number][] = [
  // near, far, bob, arm swing
  [{ dx: -3, lift: 0 }, { dx: 3, lift: 0 }, 0, 1],
  [{ dx: -2, lift: 0 }, { dx: 2, lift: 1 }, 1, 1],
  [{ dx: 0, lift: 0 }, { dx: 0, lift: 2 }, 1, 0],
  [{ dx: 2, lift: 0 }, { dx: -2, lift: 1 }, 0, -1],
  [{ dx: 3, lift: 0 }, { dx: -3, lift: 0 }, 0, -1],
  [{ dx: 2, lift: 1 }, { dx: -2, lift: 0 }, 1, -1],
  [{ dx: 0, lift: 2 }, { dx: 0, lift: 0 }, 1, 0],
  [{ dx: -2, lift: 1 }, { dx: 2, lift: 0 }, 0, 1],
]

function pose(view: View, anim: Anim, i: number): Pose {
  const side = view === 'left' || view === 'right'
  switch (anim) {
    case 'walk':
      if (side) {
        const [near, far, bob, swing] = GAIT[i % 8]
        return { ...STAND, near, far, bob, swing }
      }
      return {
        ...STAND,
        front: (['liftL', 'stand', 'liftR', 'stand'] as const)[i % 4],
        bob: i % 2,
        arms: ([[0, 1], [0, 0], [1, 0], [0, 0]] as const)[i % 4] as [number, number],
      }
    case 'idle':
      return { ...STAND, bob: i === 1 || i === 2 ? 1 : 0, blink: i === 3 }
    case 'wait':
      return [
        { ...STAND },
        { ...STAND, headDx: -1 },
        { ...STAND, headDx: -1, front: 'liftR' as const, near: { dx: -1, lift: 1 } },
        { ...STAND, bob: 1 },
      ][i % 4]
    case 'eat':
      return { ...STAND, bob: i % 2, bowl: [0, 1, 1, 0][i % 4], chew: i, blink: false }
  }
}

// ---------- composer ----------

export interface FrameSpec {
  view: View
  anim: Anim
  frame: number
  mood: Mood
}

const cache = new Map<string, Sprite>()

/** One frame of the base customer. Cached; the same spec always returns the same object. */
export function customerFrame(spec: FrameSpec): Sprite {
  const key = `${spec.view}:${spec.anim}:${spec.frame}:${spec.mood}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = spec.view === 'right' ? flipRows(drawFrame({ ...spec, view: 'left' })) : drawFrame(spec)
  const s: Sprite = { w: CHAR_W, h: CHAR_H, rows: r }
  cache.set(key, s)
  return s
}

const HEADS = { front: headFront(), back: headBack(), side: headSide() }

function drawFrame({ view, anim, frame, mood }: FrameSpec): string[] {
  const p = pose(view, anim, frame)
  const side = view === 'left' || view === 'right'
  const g = blank()
  if (side) legsSide(g, p.near, p.far)
  else legsFront(g, p.front)

  const upper = blank(CHAR_W, 27)
  const head = HEADS[side ? 'side' : view === 'back' ? 'back' : 'front'].map((r) => [...r])
  if (side) {
    torsoSide(upper)
    faceSide(head, mood, p.blink)
    stamp(upper, rows(head), p.headDx, 0)
    armSide(upper, p.swing)
  } else {
    const holding = view === 'front' && p.bowl !== undefined
    torsoFront(upper, view === 'back' ? 'back' : 'front')
    if (holding) armsHold(upper)
    else {
      armFront(upper, 4, p.arms[0])
      armFront(upper, 18, p.arms[1])
    }
    if (view === 'front') faceFront(head, mood, p.blink, p.chew ?? null)
    stamp(upper, rows(head), p.headDx, 0)
    if (holding) stamp(upper, BOWL, 6, 17 - (p.bowl ?? 0))
  }
  stamp(g, rows(upper), 0, p.bob)
  return rows(g)
}

// ---------- outfits ----------

function mix(c: number, to: number, t: number): number {
  const ch = (s: number) => {
    const a = (c >> s) & 0xff
    const b = (to >> s) & 0xff
    return Math.round(a + (b - a) * t) << s
  }
  return ch(16) | ch(8) | ch(0)
}

/** Adds the highlight and deep-shade keys a base swap implies. */
function outfit(o: Palette): Palette {
  const out: Palette = { ...o }
  if (o.h !== undefined) out.j = mix(o.h, 0xffffff, 0.2)
  if (o.x !== undefined) out.z = mix(o.x, 0xffffff, 0.3)
  if (o.S !== undefined) out.d = mix(o.S, 0x000000, 0.15)
  return out
}

/** Palette swaps over PAL. The first is the base look from the character direction. */
export const CUSTOMER_OUTFITS: readonly Palette[] = [
  { h: 0x6b3f2a, H: 0x4a2a1c, x: 0xf6c844, X: 0xd09a26, v: 0x2f4a8a, V: 0x22356a },
  { h: 0x2e2430, H: 0x1c1620, x: 0xffffff, X: 0xd9d2c4, v: 0x2e3a52, V: 0x1f2738, u: 0xd9473b, U: 0xa8302b },
  { h: 0x8a5a2a, H: 0x6b3f1c, x: 0x5bb8a6, X: 0x3a8a7a, v: 0x6b4a3a, V: 0x4a3328, u: 0xf39a3a, U: 0xc9692a },
  { h: 0x3a2a24, H: 0x241a16, x: 0xe85d3a, X: 0xb8432a, v: 0xf2e3c4, V: 0xc9b892, s: 0xe8b48a, S: 0xc48a62 },
  { h: 0x2e2430, H: 0x1c1620, x: 0xd58ac4, X: 0xa8649a, v: 0x3b4a6b, V: 0x28324a, u: 0x78c24a, U: 0x3f8a3a },
  { h: 0x5a3a2a, H: 0x3a241a, x: 0x8bc34a, X: 0x5f8f2e, v: 0x5a4a8a, V: 0x3e3366, s: 0xc98a62, S: 0xa36a48 },
].map(outfit)

// ---------- emotes ----------

/** Speech-bubble backing for emotes, 11×10 with a tail. Icons sit at (2, 1). Art pixels, not character pixels. */
export const EMOTE_BUBBLE: Sprite = sprite([
  '.kkkkkkkkk.',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  'kwwwwwwwwwk',
  '.kkkwwkkkk.',
  '...kwk.....',
  '....k......',
])

export type Emote = 'dots' | 'heart' | 'excl' | 'note' | 'anger' | 'sweat'

export const EMOTES: Record<Emote, { icon: Sprite; bubble: boolean }> = {
  dots: { bubble: true, icon: sprite(['.......', '.......', '.......', 'k.k.k..', '.......', '.......', '.......']) },
  heart: { bubble: true, icon: sprite(['.......', '.rr.rr.', 'rwrrrrr', 'rrrrrrR', '.rrrrR.', '..rrR..', '...R...']) },
  excl: { bubble: true, icon: sprite(['...r...', '...r...', '...r...', '...r...', '...R...', '.......', '...r...']) },
  note: { bubble: true, icon: sprite(['...kkk.', '...k.k.', '...k.k.', '...k.k.', '.kkk.k.', 'kkkkkk.', '.kk....']) },
  anger: { bubble: false, icon: sprite(['.r...r.', 'rr...rr', '.......', '.......', '.......', 'rr...rr', '.r...r.']) },
  sweat: { bubble: false, icon: sprite(['...u...', '..uu...', '.uuuu..', '.uwuu..', '.uuuU..', '..UU...', '.......']) },
}

function sprite(r: readonly string[]): Sprite {
  return { w: r[0].length, h: r.length, rows: r }
}

// ---------- vendor ----------

/** The vendor is seen from the front, behind the counter: upper body only. */
export const VENDOR_W = CHAR_W
export const VENDOR_H = 26
/** Row of the vendor sprite that lines up with the counter top. */
export const VENDOR_COUNTER_ROW = 24

export type VendorAnim = 'idle' | 'walk' | 'cook' | 'serve' | 'cheer' | 'wave'
export const VENDOR_ANIMS: readonly VendorAnim[] = ['idle', 'walk', 'cook', 'serve', 'cheer', 'wave']
export const VENDOR_FPS: Record<VendorAnim, number> = { idle: 3, walk: 8, cook: 6, serve: 8, cheer: 8, wave: 6 }
export const VENDOR_FRAMES = 4

const VENDOR_SHIRT = (x: number, y: number): boolean => {
  if (y < 16) return false
  const half = y === 16 ? 4 : 5
  return Math.abs(x + 0.5 - 12) <= half
}

function vendorTorso(g: Grid): void {
  part(g, (p) => {
    fill(p, VENDOR_SHIRT, 'w', 'p')
    for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17]]) p[y][x] = y === 16 ? 'S' : 's'
    // Apron: neck straps, bib with a pocket.
    for (let y = 16; y <= 18; y++) p[y][8 + (y - 16 > 1 ? 1 : 0)] = p[y][15 - (y - 16 > 1 ? 1 : 0)] = 'r'
    fill(p, both(box(8, 19, 15, 30), (x, y) => y >= 20 || (x >= 9 && x <= 14)), 'r', 'R')
    for (let x = 10; x <= 13; x++) p[22][x] = 'R'
    p[23][10] = p[23][13] = 'R'
  })
}

/** The auntie hired with the waiter: floral blouse (x/X, swapped to pink), green apron. */
function auntieTorso(g: Grid): void {
  part(g, (p) => {
    fill(p, VENDOR_SHIRT, 'x', 'X')
    for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17]]) p[y][x] = y === 16 ? 'S' : 's'
    // Little white flowers on the blouse, where the apron leaves it showing.
    for (const [x, y] of [[9, 17], [14, 17], [7, 21], [16, 23], [7, 25]]) if ('xX'.includes(p[y]?.[x] ?? '.')) p[y][x] = 'w'
    for (let y = 16; y <= 18; y++) p[y][8 + (y - 16 > 1 ? 1 : 0)] = p[y][15 - (y - 16 > 1 ? 1 : 0)] = 'g'
    fill(p, both(box(8, 19, 15, 30), (x, y) => y >= 20 || (x >= 9 && x <= 14)), 'g', 'G')
    for (let x = 10; x <= 13; x++) p[22][x] = 'G'
  })
}

/** Pink blouse for the auntie; her torso is drawn in the shirt keys. */
export const AUNTIE_SWAP: Palette = { x: 0xf08cb4, X: 0xc9638e }

/** Headband knot on the right of the head, two flaps. */
const HEADBAND_KNOT = [
  ['kk...', 'kwwk.', '.kwpk', '..kk.'],
  ['.kk..', 'kwwkk', 'kwwpk', '.kkk.'],
]

const PLATE = [
  '..kkkkkkkk..',
  '.kbbBbbbBbk.',
  'kkkkkkkkkkkk',
  '.kppppppPPk.',
  '..kkkkkkkk..',
]

/**
 * A steel wok seen from the front, stir-fry heaped inside, wooden handle on the left.
 * The vendor holds it out to their side so the smoke rises beside their face.
 */
const WOK = [
  '.kkk..kogyoorgok..',
  'kTTTkeeeeeeeeeeeek',
  '.kkkkEEEEEEEEEEEk.',
  '.....kEEEEEEEEEk..',
  '......kkkkkkkkk...',
]
/** Bits of food in the air at the top of a toss. */
const TOSSED = ['...........', '......o..g..', '.....r...y..']
/** Wok top row per cook frame (before the frame's 1-row offset): lift, toss, peak, catch. */
const WOK_Y = [18, 16, 15, 17]
/** Where the wok sprite sits across the vendor sprite; its handle meets the right hand. */
export const WOK_X = 19
/** Wok body centre, across the vendor sprite. */
export const WOK_CX = WOK_X + 10

export interface WokFrame {
  sprite: Sprite
  /** Top row in vendor-sprite rows. */
  y: number
  /** Row of the wok's rim in vendor-sprite rows; smoke starts here. */
  rimY: number
}

/** The wok in one cook frame, with food in the air at the top of the toss. */
export function wokFrame(frame: number): WokFrame {
  const f = frame % VENDOR_FRAMES
  const top = WOK_Y[f] + 1
  const peak = WOK_Y[f] === Math.min(...WOK_Y)
  const bits = peak ? TOSSED : TOSSED.map((r) => '.'.repeat(r.length))
  const w = WOK[0].length
  return {
    sprite: sprite([...bits.map((r) => r.padEnd(w, '.')), ...WOK]),
    y: top - TOSSED.length,
    rimY: top + 1,
  }
}

type Hand = [number, number]

interface VendorPose {
  bob: number
  hands: [Hand, Hand]
  mood?: Mood
  blink?: boolean
  plate?: boolean
}

const HANDS_DOWN: [Hand, Hand] = [[4, 25], [18, 25]]

function vendorPose(anim: VendorAnim, i: number): VendorPose {
  const f = i % VENDOR_FRAMES
  switch (anim) {
    case 'idle':
      return { bob: f === 1 || f === 2 ? 1 : 0, hands: HANDS_DOWN, blink: f === 3 }
    case 'walk':
      return { bob: f % 2, hands: f < 2 ? [[3, 24], [18, 25]] : [[4, 25], [19, 24]] }
    case 'cook': {
      // Right hand on the wok handle (see wokFrame), left hand stirring.
      return { bob: 0, hands: [f % 2 ? [8, 21] : [10, 22], [WOK_X + 1, WOK_Y[f] + 1]], mood: 'neutral' }
    }
    case 'serve':
      return { bob: f === 0 ? 0 : 1, hands: [[7, 19 - Math.min(f, 2)], [15, 19 - Math.min(f, 2)]], plate: true }
    case 'cheer':
      return { bob: f % 2 ? 0 : -1, hands: f % 2 ? [[1, 9], [21, 9]] : [[1, 6], [21, 6]], mood: 'excited' }
    case 'wave':
      return { bob: 0, hands: [[4, 25], f % 2 ? [21, 6] : [21, 9]] }
  }
}

/** Arm from shoulder to hand: sleeve near the shoulder, skin beyond, a round hand. */
function vendorArm(g: Grid, sx: number, h: Hand, sleeve = 'w', sleeveShade = 'p'): void {
  const [hx, hy] = h
  part(g, (p) => {
    limb(p, sx, 17, hx, hy - 1, (t) => (t < 0.3 ? sleeve : 's'), (t) => (t < 0.3 ? sleeveShade : 'S'))
    hand(p, hx, hy)
  })
}

export interface VendorSpec {
  anim: VendorAnim
  frame: number
  /** Overrides the pose's own mood. */
  mood?: Mood
  /** The vendor, or the auntie hired with the waiter. */
  who?: 'vendor' | 'auntie'
}

const vendorCache = new Map<string, Sprite>()

const VENDOR_HEAD = (() => {
  const head = headFront()
  // Headband: a white cloth band across the hair, knot on the right.
  for (let x = 0; x < VENDOR_W; x++) {
    for (const [y, c] of [[5, 'w'], [6, 'p']] as const) if ('hHj'.includes(head[y][x])) head[y][x] = c
  }
  return head
})()

/** Hair in a bun at the back of the head, a red flower pinned in it. */
const AUNTIE_HEAD = (() => {
  const bun = blank(CHAR_W, HEAD_H)
  fill(bun, ellipse(18.5, 3, 3.2, 2.8), 'h', 'H')
  const g = blank(CHAR_W, HEAD_H)
  stamp(g, rows(outline(bun)), 0, 0)
  stamp(g, rows(headFront()), 0, 0)
  for (const [x, y, c] of [[20, 1, 'r'], [19, 2, 'r'], [21, 2, 'r'], [20, 3, 'R'], [20, 2, 'y']] as const) g[y][x] = c
  return g
})()

/** One frame of the vendor or auntie. Cached; the same spec always returns the same object. */
export function vendorFrame(spec: VendorSpec): Sprite {
  const auntie = spec.who === 'auntie'
  const key = `${spec.who ?? 'vendor'}:${spec.anim}:${spec.frame % VENDOR_FRAMES}:${spec.mood ?? ''}`
  const hit = vendorCache.get(key)
  if (hit) return hit
  const p = vendorPose(spec.anim, spec.frame)
  const upper = blank(VENDOR_W, VENDOR_H + 1)

  if (auntie) auntieTorso(upper)
  else vendorTorso(upper)
  const head = (auntie ? AUNTIE_HEAD : VENDOR_HEAD).map((r) => [...r])
  if (!auntie) stamp(head, HEADBAND_KNOT[spec.frame % 2], 18, 4)
  faceFront(head, spec.mood ?? p.mood ?? 'happy', p.blink ?? false, null)
  stamp(upper, rows(head), 0, 0)
  const [sleeve, sleeveShade] = auntie ? ['x', 'X'] : ['w', 'p']
  vendorArm(upper, 4, p.hands[0], sleeve, sleeveShade)
  vendorArm(upper, 18, p.hands[1], sleeve, sleeveShade)
  if (p.plate) stamp(upper, PLATE, 6, p.hands[0][1] - 3)

  // Bob within the fixed frame: shift everything, keeping the size.
  const out = blank(VENDOR_W, VENDOR_H)
  stamp(out, rows(upper), 0, p.bob + 1)
  const s: Sprite = { w: VENDOR_W, h: VENDOR_H, rows: rows(out) }
  vendorCache.set(key, s)
  return s
}
