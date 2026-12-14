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
/** Short one-shot moves a queuing customer plays now and then, then goes back to waiting. */
export type Fidget = 'scratch' | 'stretch' | 'peek' | 'tap'
export type Anim = 'idle' | 'walk' | 'wait' | 'eat' | Fidget
export type Mood = 'neutral' | 'happy' | 'bored' | 'angry' | 'excited'

export const VIEWS: readonly View[] = ['front', 'right', 'back', 'left']
export const FIDGETS: readonly Fidget[] = ['scratch', 'stretch', 'peek', 'tap']
export const ANIMS: readonly Anim[] = ['idle', 'walk', 'wait', 'eat', ...FIDGETS]
export const MOODS: readonly Mood[] = ['neutral', 'happy', 'excited', 'bored', 'angry']

/** Frames per second each animation is designed for. */
export const ANIM_FPS: Record<Anim, number> = { idle: 5, walk: 10, wait: 3, eat: 5, scratch: 8, stretch: 6, peek: 5, tap: 8 }

export function frameCount(view: View, anim: Anim): number {
  if (anim === 'walk') return 8
  if (anim === 'idle') return IDLE.length
  if (anim in FIDGET_POSES) return FIDGET_POSES[anim as Fidget].length
  return 4
}

/** Seconds a fidget takes to play once. */
export function fidgetSec(f: Fidget): number {
  return FIDGET_POSES[f].length / ANIM_FPS[f]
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

/** Bottom edge of the fringe per column, from column `x0`. Face shows at or below it. */
const bangs = (x0: number, ys: readonly number[]): Record<number, number> => Object.fromEntries(ys.map((y, i) => [i + x0, y]))

/** No face shows in this column: hair covers it. */
const COVER = 99

const FACE_FRONT = ellipse(12, 11, 6.9, 6.2)
const FACE_SIDE = ellipse(10, 11, 6.6, 6.2)
const above = (yMax: number): Mask => (_, y) => y <= yMax

const HEAD_FRONT = ellipse(12, 8.5, 8.2, 7.6)
const HEAD_SIDE = ellipse(13, 8.5, 8, 7.6)

export type Hair = 'bowl' | 'short' | 'long' | 'ponytail' | 'cap'
export const HAIRS: readonly Hair[] = ['bowl', 'short', 'long', 'ponytail', 'cap']

type HeadView = 'front' | 'back' | 'side'

interface HairStyle {
  /** Hair masks per view; side faces left. */
  mask: Record<HeadView, Mask>
  bangFront: Record<number, number>
  bangSide: Record<number, number>
  /** Skin under the hair from behind: the nape shows. */
  nape?: boolean
  /** Ear on the side view. */
  ear?: boolean
  /** Extra pixels after hair and face: parting, tie, cap, ears. */
  decorate?: (g: Grid, view: HeadView) => void
}

/** Two-pixel ears at the head's sides, rows 11–12. */
function ears(g: Grid): void {
  for (const [x, c] of [[4, 's'], [19, 'S']] as const) g[11][x] = g[12][x] = c
}

/** Paints `c` over every hair pixel of a mask (shade keys stay shaded). */
function cap(g: Grid, dome: Mask, brim: readonly [number, number, number]): void {
  fill(g, dome, 'q', 'Q')
  const [y, x0, x1] = brim
  for (let x = x0; x <= x1; x++) g[y][x] = 'Q'
}

const HAIR_STYLES: Record<Hair, HairStyle> = {
  // The base look: a rounded mop with a jagged fringe.
  bowl: {
    mask: { front: both(HEAD_FRONT, above(14)), back: both(HEAD_FRONT, above(15)), side: both(HEAD_SIDE, above(15)) },
    bangFront: bangs(5, [13, 11, 8, 7, 8, 7, 6, 6, 7, 8, 7, 8, 11, 13]),
    bangSide: bangs(3, [8, 7, 6, 7, 7, 6, 7, 8, 10, 13, 16, 16, 16, 16]),
    ear: true,
  },
  // Crew cut: a straight high fringe, sides clipped above the ears.
  short: {
    mask: {
      front: both(ellipse(12, 8, 7.8, 7), above(10)),
      back: both(ellipse(12, 8, 7.8, 7), above(12)),
      side: both(ellipse(13, 8, 7.6, 7), above(12)),
    },
    bangFront: bangs(5, [10, 8, 6, 5, 5, 5, 5, 5, 5, 5, 5, 6, 8, 10]),
    bangSide: bangs(3, [9, 7, 6, 5, 5, 5, 5, 6, 8, 11, 13, 13, 13, 13]),
    nape: true,
    ear: true,
    decorate: (g, view) => view !== 'side' && ears(g),
  },
  // Shoulder-length with a centre parting; it hides the ears.
  long: {
    mask: {
      front: any(both(ellipse(12, 8.5, 8.4, 7.8), above(14)), box(4, 8, 6, 15), box(17, 8, 19, 15)),
      back: any(both(ellipse(12, 8.5, 8.4, 7.8), above(14)), box(4, 8, 19, 15)),
      side: any(both(HEAD_SIDE, above(15)), box(12, 8, 18, 15)),
    },
    bangFront: bangs(5, [COVER, COVER, 8, 6, 5, 4, 4, 4, 4, 5, 6, 8, COVER, COVER]),
    bangSide: bangs(3, [8, 7, 6, 7, 7, 6, 7, 8, 10, COVER, COVER, COVER, COVER, COVER]),
    decorate: (g, view) => {
      if (view === 'side') return
      for (let y = 1; y <= 3; y++) if ('hj'.includes(g[y][12])) g[y][12] = 'H'
    },
  },
  // Swept back into a tail with a red tie; the tail peeks out from the front.
  ponytail: {
    mask: {
      front: any(both(ellipse(12, 8.5, 8, 7.4), above(11)), ellipse(20.5, 9, 1.8, 3.6)),
      back: any(both(ellipse(12, 8.5, 8, 7.4), above(11)), ellipse(12, 13.5, 2.6, 3.8)),
      side: any(both(ellipse(13, 8.5, 8, 7.4), above(11)), ellipse(19.5, 11, 2.2, 4.5)),
    },
    bangFront: bangs(5, [11, 9, 7, 6, 5, 5, 5, 5, 5, 5, 6, 7, 9, 11]),
    bangSide: bangs(3, [8, 7, 6, 5, 5, 5, 6, 7, 9, 11, 13, 13, 13, 13]),
    nape: true,
    ear: true,
    decorate: (g, view) => {
      if (view === 'back') {
        g[10][11] = g[10][12] = 'r'
        g[10][13] = 'R'
      } else if (view === 'side') g[8][17] = g[9][17] = 'r'
    },
  },
  // Baseball cap over short hair; the brim points forward.
  cap: {
    mask: { front: both(HEAD_FRONT, above(10)), back: both(HEAD_FRONT, above(13)), side: both(HEAD_SIDE, above(12)) },
    bangFront: bangs(5, [11, 10, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 10, 11]),
    bangSide: bangs(3, [8, 8, 8, 8, 8, 8, 8, 8, 9, 11, 13, 13, 13, 13]),
    nape: true,
    ear: true,
    decorate: (g, view) => {
      if (view === 'front') {
        cap(g, both(HEAD_FRONT, above(6)), [7, 5, 18])
        g[3][9] = g[3][10] = 'w'
      } else if (view === 'back') {
        cap(g, both(HEAD_FRONT, above(7)), [7, 11, 12])
        g[7][11] = g[7][12] = 'e'
      } else {
        cap(g, both(HEAD_SIDE, above(6)), [7, 0, 12])
        for (let x = 1; x <= 4; x++) g[6][x] = 'q'
      }
    },
  },
}

/** Shine on the hair: a short arc near the crown, upper left. */
function hairShine(g: Grid, cx: number): void {
  for (const [x, y] of [[cx - 5, 5], [cx - 4, 4], [cx - 3, 3], [cx - 2, 3]]) if (g[y][x] === 'h') g[y][x] = 'j'
}

/** Skin directly under hair or a cap is in its shadow. */
function hairShadow(g: Grid): void {
  for (let y = 1; y < g.length; y++)
    for (let x = 0; x < g[0].length; x++) if (g[y][x] === 's' && 'hHjqQ'.includes(g[y - 1][x])) g[y][x] = 'S'
}

function headFront(h: HairStyle): Grid {
  const g = blank(CHAR_W, HEAD_H)
  fill(g, h.mask.front, 'h', 'H')
  hairShine(g, 12)
  fill(g, both(FACE_FRONT, (x, y) => y >= (h.bangFront[x] ?? COVER)), 's', 'S')
  h.decorate?.(g, 'front')
  hairShadow(g)
  return neck(outline(g), 10)
}

function headBack(h: HairStyle): Grid {
  const g = blank(CHAR_W, HEAD_H)
  if (h.nape) fill(g, FACE_FRONT, 's', 'S')
  fill(g, h.mask.back, 'h', 'H')
  hairShine(g, 12)
  // Strands at the nape.
  for (const x of [7, 10, 13, 16]) for (let y = 12; y <= 15; y++) if (g[y][x] === 'h') g[y][x] = 'H'
  h.decorate?.(g, 'back')
  hairShadow(g)
  return neck(outline(g), 10)
}

/** Facing left. */
function headSide(h: HairStyle): Grid {
  const g = blank(CHAR_W, HEAD_H)
  fill(g, h.mask.side, 'h', 'H')
  hairShine(g, 13)
  fill(g, both(FACE_SIDE, (x, y) => y >= (h.bangSide[x] ?? COVER)), 's', 'S')
  // Nose.
  g[12][3] = 's'
  h.decorate?.(g, 'side')
  hairShadow(g)
  if (h.ear) {
    // Ear over the hair.
    g[11][14] = g[12][14] = 's'
    g[11][15] = g[12][15] = 'S'
  }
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

/** Lift of the left and right foot in the front view, in rows (0 = planted). */
type FrontLegs = readonly [number, number]

function legFront(g: Grid, x: number, lift: number, shoeX: number): void {
  part(g, (p) => {
    fill(p, box(x, 26, x + 2, 28 - lift), 's', 'S')
    const y = 29 - lift
    fill(p, box(shoeX, y, shoeX + 3, y), 'w', 'p')
    for (let sx = shoeX; sx <= shoeX + 3; sx++) p[y + 1][sx] = 'E'
  })
}

function legsFront(g: Grid, pose: FrontLegs): void {
  legFront(g, 8, pose[0], 7)
  legFront(g, 13, pose[1], 13)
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

/** Arm raised from the shoulder at `sx` to a hand at `to`, over the head. */
function armReach(g: Grid, sx: number, [hx, hy]: Pt): void {
  part(g, (p) => {
    limb(p, sx, 17, hx, hy + 1, (t) => (t < 0.35 ? 'x' : 's'), (t) => (t < 0.35 ? 'X' : 'S'))
    hand(p, hx, hy)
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
  /** Head offset on top of `bob`, so the head can trail the torso by a frame. */
  headDy?: number
  headDx: number
  blink: boolean
  front: FrontLegs
  near: Foot
  far: Foot
  swing: number
  /** Front arms: lift of the left and right hand. */
  arms: readonly [number, number]
  /**
   * Front/back view: hands raised to a point (scratching the head, stretching),
   * drawn in front of the head. null keeps that arm hanging.
   */
  reach?: readonly [Pt | null, Pt | null]
  /** Eat: bowl height above the default (0 = chest, 1 = at mouth). */
  bowl?: number
  chew?: number
}

const STAND: Pose = {
  bob: 0,
  headDx: 0,
  blink: false,
  front: [0, 0],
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

/**
 * A slow breath: the shoulders sink, the head follows a frame later, then both
 * rise with the head trailing again. Blinks come from the scene, not this loop.
 */
const IDLE: readonly Pick<Pose, 'bob' | 'headDy'>[] = [
  { bob: 0, headDy: 0 },
  { bob: 0, headDy: 0 },
  { bob: 1, headDy: -1 },
  { bob: 1, headDy: 0 },
  { bob: 1, headDy: 0 },
  { bob: 1, headDy: 0 },
  { bob: 0, headDy: 1 },
  { bob: 0, headDy: 0 },
]

type Pt = readonly [number, number]

/**
 * Front/back walk, eight frames like the side walk: contact (body low, feet
 * planted), lift, pass (foot highest, opposite arm furthest forward), set down.
 */
const WALK_FRONT: readonly Partial<Pose>[] = [
  { front: [0, 0], bob: 1, arms: [0, 0] },
  { front: [1, 0], bob: 0, arms: [0, 1] },
  { front: [2, 0], bob: 0, arms: [0, 2] },
  { front: [1, 0], bob: 0, arms: [0, 1] },
  { front: [0, 0], bob: 1, arms: [0, 0] },
  { front: [0, 1], bob: 0, arms: [1, 0] },
  { front: [0, 2], bob: 0, arms: [2, 0] },
  { front: [0, 1], bob: 0, arms: [1, 0] },
]

const UP = (l: Pt | null, r: Pt | null): Pick<Pose, 'reach'> => ({ reach: [l, r] })

const FIDGET_POSES: Record<Fidget, readonly Partial<Pose>[]> = {
  // Right hand up to the side of the head, a few scratches, head tipped away.
  scratch: [
    {},
    UP(null, [19, 16]),
    { ...UP(null, [19, 11]), headDx: -1 },
    { ...UP(null, [20, 10]), headDx: -1 },
    { ...UP(null, [19, 11]), headDx: -1 },
    { ...UP(null, [20, 10]), headDx: -1 },
    { ...UP(null, [19, 11]), headDx: -1 },
    { ...UP(null, [20, 10]), headDx: -1 },
    UP(null, [19, 16]),
    {},
  ],
  // Both arms out and up, held, then down with a little settle.
  stretch: [
    {},
    UP([3, 13], [20, 13]),
    UP([2, 8], [21, 8]),
    { ...UP([2, 7], [21, 7]), blink: true },
    { ...UP([2, 7], [21, 7]), blink: true },
    UP([2, 8], [21, 8]),
    UP([3, 13], [20, 13]),
    { bob: 1 },
    {},
    {},
  ],
  // Leans to look past the queue one way, then the other.
  peek: [{}, { headDx: -1 }, { headDx: -1, bob: 1 }, { headDx: -1 }, {}, { headDx: 1 }, { headDx: 1, bob: 1 }, { headDx: 1 }, {}],
  // Impatient foot tapping.
  tap: [
    {},
    { front: [0, 1], near: { dx: -1, lift: 1 } },
    {},
    { front: [0, 1], near: { dx: -1, lift: 1 } },
    {},
    { front: [0, 1], near: { dx: -1, lift: 1 } },
    {},
    {},
  ],
}

function pose(view: View, anim: Anim, i: number): Pose {
  const side = view === 'left' || view === 'right'
  switch (anim) {
    case 'walk':
      if (side) {
        const [near, far, bob, swing] = GAIT[i % 8]
        return { ...STAND, near, far, bob, swing }
      }
      return { ...STAND, ...WALK_FRONT[i % WALK_FRONT.length] }
    case 'idle':
      return { ...STAND, ...IDLE[i % IDLE.length] }
    case 'wait':
      return [
        { ...STAND },
        { ...STAND, headDx: -1 },
        { ...STAND, headDx: -1, front: [0, 1] as const, near: { dx: -1, lift: 1 } },
        { ...STAND, bob: 1 },
      ][i % 4]
    case 'eat':
      return { ...STAND, bob: i % 2, bowl: [0, 1, 1, 0][i % 4], chew: i, blink: false }
    default: {
      const f = FIDGET_POSES[anim]
      return { ...STAND, ...f[i % f.length] }
    }
  }
}

// ---------- composer ----------

export interface FrameSpec {
  view: View
  anim: Anim
  frame: number
  mood: Mood
  /** Hairstyle; the base look when left out. */
  hair?: Hair
  /** Eyes shut this frame, on top of any blink the animation has. */
  blink?: boolean
}

const cache = new Map<string, Sprite>()

/** One frame of the base customer. Cached; the same spec always returns the same object. */
export function customerFrame(spec: FrameSpec): Sprite {
  const key = `${spec.view}:${spec.anim}:${spec.frame}:${spec.mood}:${spec.hair ?? 'bowl'}:${spec.blink ? 1 : 0}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = spec.view === 'right' ? flipRows(drawFrame({ ...spec, view: 'left' })) : drawFrame(spec)
  const s: Sprite = { w: CHAR_W, h: CHAR_H, rows: r }
  cache.set(key, s)
  return s
}

const HEADS = Object.fromEntries(
  HAIRS.map((hair) => {
    const h = HAIR_STYLES[hair]
    return [hair, { front: headFront(h), back: headBack(h), side: headSide(h) }]
  }),
) as Record<Hair, Record<HeadView, Grid>>

const HAIR_PX = 'hHj'

/** Rows the head sits below the top of the frame: body bob plus its own trail. */
function headY(view: View, anim: Anim, frame: number): number {
  const p = pose(view, anim, frame)
  return p.bob + (p.headDy ?? 0)
}

/**
 * Hair trails the head by a frame. When the head has just dropped (`lag` < 0) the
 * crown is still a row higher and the ends haven't come down yet; when it has just
 * risen (`lag` > 0) the crown sits a row lower and the ends hang a row longer.
 * Caps and skin are rigid: only hair pixels move.
 */
function trailHair(g: Grid, top: number, lag: number): Grid {
  if (lag === 0) return g
  const h = g.length
  for (let x = 0; x < g[0].length; x++) {
    // Crown: the outline above the first hair pixel in this column.
    let y = 0
    while (y < h && g[y][x] === '.') y++
    if (y < h - 1 && g[y][x] === 'k' && HAIR_PX.includes(g[y + 1][x])) {
      if (lag < 0 && y > 0) {
        g[y - 1][x] = 'k'
        g[y][x] = g[y + 1][x]
      } else if (lag > 0 && y > top - 1 && HAIR_PX.includes(g[y + 2]?.[x] ?? '')) {
        g[y][x] = '.'
        g[y + 1][x] = 'k'
      }
    }
    // Ends: the lowest hair pixel with only outline and air below it.
    for (let e = top + HEAD_H - 2; e >= top + 10; e--) {
      if (!HAIR_PX.includes(g[e][x]) || g[e + 1]?.[x] !== 'k') continue
      const below = g[e + 2]?.[x]
      // Only ends that hang in the air move; hair over a face or an ear stays put.
      if (below !== undefined && below !== '.') break
      if (lag < 0 && HAIR_PX.includes(g[e - 1][x])) {
        g[e][x] = 'k'
        g[e + 1][x] = '.'
      } else if (lag > 0 && below === '.') {
        g[e + 1][x] = g[e][x]
        g[e + 2][x] = 'k'
      }
      break
    }
  }
  // Columns move one at a time, so re-ink the edge, then drop ink left floating
  // above a crown that sank (outline() only inks pixels that touch colour).
  const out = outline(g)
  for (let y = 0; y < top + 9; y++)
    for (let x = 0; x < out[0].length; x++) {
      if (out[y][x] !== 'k') continue
      const near = [out[y - 1]?.[x], out[y + 1]?.[x], out[y][x - 1], out[y][x + 1]]
      if (!near.some((c) => c !== undefined && c !== '.' && c !== 'k')) out[y][x] = '.'
    }
  return out
}

function drawFrame({ view, anim, frame, mood, hair = 'bowl', blink = false }: FrameSpec): string[] {
  const p = pose(view, anim, frame)
  const side = view === 'left' || view === 'right'
  const shut = p.blink || blink
  const g = blank()
  if (side) legsSide(g, p.near, p.far)
  else legsFront(g, p.front)

  // Body behind the head, the head itself, then whatever is held in front of it.
  const behind = blank(CHAR_W, 27)
  const before = blank(CHAR_W, 27)
  const head = HEADS[hair][side ? 'side' : view === 'back' ? 'back' : 'front'].map((r) => [...r])
  if (side) {
    torsoSide(behind)
    faceSide(head, mood, shut)
    armSide(before, p.swing)
  } else {
    const holding = view === 'front' && p.bowl !== undefined
    torsoFront(behind, view === 'back' ? 'back' : 'front')
    if (holding) armsHold(behind)
    else
      ([4, 18] as const).forEach((x, i) => {
        const to = p.reach?.[i]
        if (to) armReach(before, x, to)
        else armFront(behind, x, p.arms[i])
      })
    if (view === 'front') faceFront(head, mood, shut, p.chew ?? null)
    if (holding) stamp(before, BOWL, 6, 17 - (p.bowl ?? 0))
  }

  const y = headY(view, anim, frame)
  const prev = headY(view, anim, (frame + frameCount(view, anim) - 1) % frameCount(view, anim))
  // The head grid gets a spare row above so a lifted crown is not clipped.
  const lifted = blank(CHAR_W, HEAD_H + 2)
  stamp(lifted, rows(head), 0, 1)
  stamp(g, rows(behind), 0, p.bob)
  stamp(g, rows(trailHair(lifted, 1, prev - y)), p.headDx, y - 1)
  stamp(g, rows(before), 0, p.bob)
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
  const head = headFront(HAIR_STYLES.bowl)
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
  stamp(g, rows(headFront(HAIR_STYLES.bowl)), 0, 0)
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
