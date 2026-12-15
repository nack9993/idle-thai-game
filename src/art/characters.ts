/**
 * Animated 24×32 characters in a 16-bit style, on the same pixel grid as the
 * scene: chunky chibi proportions, a one-pixel ink outline and two-tone
 * shading lit from the top-left. Heads, torsos, legs and arms are drawn
 * procedurally, then outlined; faces are small hand-drawn patches per mood.
 * Pure data and string maps: no Pixi or DOM imports.
 */
import { DRAWN_HEADS } from './drawnHeads'
import type { Palette, Sprite } from './pixels'
import { auntie as auntieSheet } from './sheets/auntie'
import { rim } from './sheets/rim'

export const CHAR_W = 24
export const CHAR_H = 32
/** Art pixels per character pixel: characters share the scene's grid. */
export const CHAR_SCALE = 1

export type View = 'front' | 'back' | 'left' | 'right'
/** Short one-shot moves a queuing customer plays now and then, then goes back to waiting. */
export type Fidget = 'scratch' | 'stretch' | 'peek' | 'tap' | 'watch' | 'hop'
export type Anim = 'idle' | 'walk' | 'wait' | 'eat' | Fidget
export type Mood = 'neutral' | 'happy' | 'bored' | 'angry' | 'excited'

export const VIEWS: readonly View[] = ['front', 'right', 'back', 'left']
export const FIDGETS: readonly Fidget[] = ['scratch', 'stretch', 'peek', 'tap', 'watch', 'hop']
export const ANIMS: readonly Anim[] = ['idle', 'walk', 'wait', 'eat', ...FIDGETS]
export const MOODS: readonly Mood[] = ['neutral', 'happy', 'excited', 'bored', 'angry']
/** What they carry or wear over the shirt. A tie comes with long trousers. */
export type Gear = 'backpack' | 'tie' | 'plain'
export const GEARS: readonly Gear[] = ['backpack', 'tie', 'plain']

/** Frames per second each animation is designed for. */
export const ANIM_FPS: Record<Anim, number> = { idle: 5, walk: 10, wait: 3, eat: 5, scratch: 8, stretch: 6, peek: 5, tap: 8, watch: 5, hop: 6 }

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

/** Rows the whole character is lifted off the ground this frame (the hop leaves the floor). */
export function jumpRows(anim: Anim, frame: number): number {
  return anim === 'hop' ? HOP_JUMP[frame % HOP_JUMP.length] : 0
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

export const HEAD_H = 18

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

export type HeadView = 'front' | 'back' | 'side'
export const HEAD_VIEWS: readonly HeadView[] = ['front', 'side', 'back']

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
function hairShadow(g: Grid, hair = 'hHjqQ'): void {
  for (let y = 1; y < g.length; y++)
    for (let x = 0; x < g[0].length; x++) if (g[y][x] === 's' && hair.includes(g[y - 1][x])) g[y][x] = 'S'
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
/**
 * Customer faces in the softer chibi style: tall 1×2 ink eyes with no white, a coral blush that
 * is always there, and a mouth only when the mood needs one. Eyes sit in the inner column of the
 * 2×3 patch (the left patch is mirrored for the right eye), so they read as a pair.
 */
const SOFT_FACES: Record<Mood, Face> = {
  neutral: { eye: ['.k', '.k', '.k'], mirror: true, mouth: ['....', '....'], blush: true },
  happy: { eye: ['.k', '.k', '.k'], mirror: true, mouth: ['k..k', '.kk.'], blush: true },
  excited: { eye: ['.w', '.k', '.k'], mirror: true, mouth: ['.kk.', '.RR.'], blush: true },
  bored: { eye: ['..', 'kk', '.k'], mirror: true, mouth: ['....', '.kk.'], blush: true },
  angry: { eye: ['k.', '.k', '.k'], mirror: true, mouth: ['.kk.', 'k..k'], blush: true },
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

function faceFront(g: Grid, mood: Mood, blink: boolean, chew: number | null, faces = FACES): void {
  const f = faces[mood]
  const eye = blink ? BLINK : f.eye
  stamp(g, eye, 8, EYE_Y)
  stamp(g, f.mirror && !blink ? flipRows(eye) : eye, 14, EYE_Y)
  stamp(g, chew === null ? f.mouth : CHEW[chew % 2], 10, MOUTH_Y)
  if (f.blush) for (const x of [6, 7, 16, 17]) g[EYE_Y + 3][x] = 'c'
}

/** Side face, facing left. */
function faceSide(g: Grid, mood: Mood, blink: boolean, faces = FACES): void {
  const f = faces[mood]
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

function torsoFront(g: Grid, view: 'front' | 'back', gear: Gear): void {
  part(g, (p) => {
    fill(p, SHIRT, 'x', 'X', 'z')
    if (view === 'front') {
      // Collar, then backpack straps or a tie.
      for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17]]) p[y][x] = y === 16 ? 'S' : 's'
      if (gear === 'backpack')
        for (let y = 17; y <= 22; y++) {
          p[y][8] = 'u'
          p[y][15] = 'U'
        }
      if (gear === 'tie') {
        // Pressed collar points either side of the knot, the tie in the outfit's accent (u/U).
        p[17][10] = p[17][13] = 'w'
        p[16][10] = p[16][13] = 'z'
        p[17][11] = 'u'
        p[17][12] = 'U'
        for (let y = 18; y <= 21; y++) {
          p[y][11] = 'u'
          p[y][12] = 'U'
        }
        p[22][11] = 'U'
        p[22][12] = 'x'
      }
    } else if (gear === 'backpack') {
      // Backpack: body with a flap and a buckle.
      fill(p, any(box(8, 17, 15, 22), box(9, 16, 14, 16)), 'u', 'U')
      for (let x = 8; x <= 15; x++) p[19][x] = 'k'
      p[20][11] = p[20][12] = 'e'
    } else {
      // Plain back: a shoulder seam.
      for (let x = 8; x <= 15; x++) if (p[18][x] === 'x') p[18][x] = 'X'
    }
    fill(p, SHORTS_FRONT, 'v', 'V')
    // Shirt tucked into a belt with a brass buckle.
    if (gear === 'tie') {
      for (let x = 7; x <= 16; x++) p[23][x] = 'B'
      if (view === 'front') p[23][11] = p[23][12] = 'Y'
    }
  })
}

/** Facing left; the near arm is added separately. */
function torsoSide(g: Grid, gear: Gear): void {
  // Backpack sits behind the body.
  if (gear === 'backpack') part(g, (p) => fill(p, any(box(14, 17, 17, 22), box(15, 16, 16, 16)), 'u', 'U'))
  part(g, (p) => {
    fill(p, any(box(8, 17, 14, 22), box(9, 16, 13, 16)), 'x', 'X', 'z')
    fill(p, any(box(8, 23, 14, 24), box(9, 25, 13, 25)), 'v', 'V')
    // Strap over the shoulder, or the tie hanging at the chest.
    if (gear === 'backpack') for (let y = 16; y <= 20; y++) p[y][13] = 'u'
    if (gear === 'tie') {
      for (let y = 17; y <= 21; y++) p[y][8] = y === 17 ? 'U' : 'u'
      p[16][9] = 'w'
      for (let x = 8; x <= 14; x++) p[23][x] = 'B'
    }
  })
}

// ---------- legs (rows 25–31) ----------

/** Lift of the left and right foot in the front view, in rows (0 = planted). */
type FrontLegs = readonly [number, number]

function legFront(g: Grid, x: number, lift: number, shoeX: number, trousers: boolean): void {
  part(g, (p) => {
    fill(p, box(x, 26, x + 2, 28 - lift), trousers ? 'v' : 's', trousers ? 'V' : 'S')
    const y = 29 - lift
    // Sneakers, or polished leather shoes with trousers.
    fill(p, box(shoeX, y, shoeX + 3, y), trousers ? 'B' : 'w', trousers ? 'B' : 'p')
    if (trousers) p[y][shoeX + 1] = 'b'
    for (let sx = shoeX; sx <= shoeX + 3; sx++) p[y + 1][sx] = trousers ? 'k' : 'E'
  })
}

function legsFront(g: Grid, pose: FrontLegs, trousers: boolean): void {
  legFront(g, 8, pose[0], 7, trousers)
  legFront(g, 13, pose[1], 13, trousers)
}

interface Foot {
  dx: number
  lift: number
}

/** Side legs (facing left): far leg in shade, near leg on top. */
function legsSide(g: Grid, near: Foot, far: Foot, trousers: boolean): void {
  const [lit, mid, deep] = trousers ? ['v', 'V', 'V'] : ['s', 'S', 'd']
  const leg = (hipX: number, foot: Foot, shade: boolean) =>
    part(g, (p) => {
      const ankleY = 28 - foot.lift
      const fx = hipX + foot.dx
      limb(p, hipX, 25, fx, ankleY, () => (shade ? mid : lit), () => (shade ? deep : mid))
      for (let x = fx - 1; x <= fx + 2; x++) {
        if (trousers) p[ankleY + 1][x] = shade ? 'B' : x === fx - 1 ? 'b' : 'B'
        else p[ankleY + 1][x] = shade ? 'p' : 'w'
        p[ankleY + 2][x] = trousers ? 'k' : shade ? 'E' : 'e'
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

/** Leather briefcase with a brass clasp; the handle sits just under the hand that carries it. */
const BRIEFCASE = [
  '.kkkk.',
  'kkkkkk',
  'ktttTk',
  'kttYTk',
  'kTTTTk',
  'kkkkkk',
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
  // Lifts the left wrist to the chest and glances down at the watch, twice.
  watch: [
    {},
    UP([6, 20], null),
    { ...UP([7, 18], null), headDx: -1, headDy: 1 },
    { ...UP([7, 18], null), headDx: -1, headDy: 1 },
    { ...UP([7, 18], null), headDx: -1, headDy: 1, blink: true },
    { ...UP([7, 18], null), headDx: -1, headDy: 1 },
    UP([6, 20], null),
    {},
  ],
  // Crouch, spring up with both arms high, land: a happy little hop. The lift
  // off the ground comes from jumpRows().
  hop: [
    {},
    { bob: 1 },
    { ...UP([3, 12], [20, 12]), front: [1, 1], near: { dx: -1, lift: 1 }, far: { dx: 1, lift: 1 } },
    { ...UP([2, 9], [21, 9]), front: [1, 1], near: { dx: -1, lift: 1 }, far: { dx: 1, lift: 1 } },
    UP([3, 12], [20, 12]),
    { bob: 1 },
    // Two plain frames: the hair settles after the landing.
    {},
    {},
  ],
}

/** Rows off the ground per hop frame. */
const HOP_JUMP: readonly number[] = [0, 0, 2, 3, 1, 0, 0, 0]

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

/** Thin grey frames: a rim beside and under each eye, a bridge between. Drawn after the face. */
function glassesFront(g: Grid): void {
  for (const ex of [8, 14]) for (const [dx, dy] of [[-1, 1], [2, 1], [-1, 2], [2, 2], [0, 3], [1, 3]]) g[EYE_Y + dy][ex + dx] = 'E'
  g[EYE_Y + 1][11] = g[EYE_Y + 1][12] = 'E'
}

/** Facing left: the front rim, then the arm back to the ear. */
function glassesSide(g: Grid): void {
  for (const [x, y] of [[4, 10], [4, 11], [5, 12], [6, 12], [7, 10], [7, 11], [8, 10], [9, 10], [10, 10], [11, 10], [12, 10], [13, 10]])
    if (g[y]?.[x] !== undefined && 'sSc'.includes(g[y][x])) g[y][x] = 'E'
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
  /** Backpack (the base look), tie with trousers, or nothing. */
  gear?: Gear
}

const cache = new Map<string, Sprite>()

/** One frame of the base customer. Cached; the same spec always returns the same object. */
export function customerFrame(spec: FrameSpec): Sprite {
  const key = `${spec.view}:${spec.anim}:${spec.frame}:${spec.mood}:${spec.hair ?? 'bowl'}:${spec.blink ? 1 : 0}:${spec.gear ?? 'backpack'}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = spec.view === 'right' ? flipRows(drawFrame({ ...spec, view: 'left' })) : drawFrame(spec)
  const s: Sprite = { w: CHAR_W, h: CHAR_H, rows: r }
  cache.set(key, s)
  return s
}

/** Heads built from HAIR_STYLES, before any hand-drawn replacement. */
const BUILT_HEADS = Object.fromEntries(
  HAIRS.map((hair) => {
    const h = HAIR_STYLES[hair]
    return [hair, { front: headFront(h), back: headBack(h), side: headSide(h) }]
  }),
) as Record<Hair, Record<HeadView, Grid>>

/** The heads in use: a hand-drawn head from drawnHeads.ts where there is one, else the built one. */
const HEADS = Object.fromEntries(
  HAIRS.map((hair) => [hair, Object.fromEntries(HEAD_VIEWS.map((v) => [v, (DRAWN_HEADS[hair]?.[v] ?? BUILT_HEADS[hair][v]).map((r) => [...r])]))]),
) as Record<Hair, Record<HeadView, Grid>>

/**
 * A head's rows (24×18, no face: the face is stamped per frame). `built` gives the head
 * made from HAIR_STYLES, ignoring any hand-drawn one. Side faces left.
 */
export function headRows(hair: Hair, view: HeadView, built = false): string[] {
  return rows((built ? BUILT_HEADS : HEADS)[hair][view])
}

/**
 * Swaps in a head for the hair editor's live preview (null goes back to the built one).
 * Clears cached frames so customerFrame draws with it at once.
 */
export function previewHead(hair: Hair, view: HeadView, head: readonly string[] | null): void {
  HEADS[hair][view] = (head ?? rows(BUILT_HEADS[hair][view])).map((r) => [...r])
  cache.clear()
}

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

function drawFrame({ view, anim, frame, mood, hair = 'bowl', blink = false, gear = 'backpack' }: FrameSpec): string[] {
  const p = pose(view, anim, frame)
  const side = view === 'left' || view === 'right'
  const shut = p.blink || blink
  const trousers = gear === 'tie'
  const g = blank()
  if (side) legsSide(g, p.near, p.far, trousers)
  else legsFront(g, p.front, trousers)

  // Body behind the head, the head itself, then whatever is held in front of it.
  const behind = blank(CHAR_W, 27)
  const before = blank(CHAR_W, 27)
  const head = HEADS[hair][side ? 'side' : view === 'back' ? 'back' : 'front'].map((r) => [...r])
  const office = gear === 'tie'
  if (side) {
    torsoSide(behind, gear)
    faceSide(head, mood, shut, SOFT_FACES)
    if (office) glassesSide(head)
    armSide(before, p.swing)
  } else {
    const holding = view === 'front' && p.bowl !== undefined
    torsoFront(behind, view === 'back' ? 'back' : 'front', gear)
    if (holding) armsHold(behind)
    else
      ([4, 18] as const).forEach((x, i) => {
        const to = p.reach?.[i]
        if (to) armReach(before, x, to)
        else armFront(behind, x, p.arms[i])
      })
    if (view === 'front') faceFront(head, mood, shut, p.chew ?? null, SOFT_FACES)
    if (office && view === 'front') glassesFront(head)
    if (holding) stamp(before, BOWL, 6, 17 - (p.bowl ?? 0))
  }
  // The briefcase hangs below the hand that carries it (x 18 front and back, the near
  // hand from the side) and is set down by the foot while that hand is busy.
  let briefcase: [number, number] | null = null
  if (office) {
    if (side) briefcase = [10 + p.swing * 2 - 2, 24 + p.bob]
    else if (view === 'front' && p.bowl !== undefined) briefcase = [17, 25]
    else if (p.reach?.[1]) briefcase = [17, 25]
    else briefcase = [16, 24 - p.arms[1] + p.bob]
  }

  const y = headY(view, anim, frame)
  const prev = headY(view, anim, (frame + frameCount(view, anim) - 1) % frameCount(view, anim))
  // The head grid gets a spare row above so a lifted crown is not clipped.
  const lifted = blank(CHAR_W, HEAD_H + 2)
  stamp(lifted, rows(head), 0, 1)
  stamp(g, rows(behind), 0, p.bob)
  stamp(g, rows(trailHair(lifted, 1, prev - y)), p.headDx, y - 1)
  stamp(g, rows(before), 0, p.bob)
  if (briefcase) stamp(g, BRIEFCASE, ...briefcase)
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

const CUSTOMER_INK = 0x24161f

/** Adds the highlight and deep-shade keys a base swap implies. */
function outfit(o: Palette): Palette {
  const out: Palette = { ...o }
  // A warm caramel shine, so dark hair still catches the light.
  if (o.h !== undefined) out.j = mix(o.h, 0xffb070, 0.35)
  // Customers get a deeper plum-black ink than the scene's brown outline, for crisper edges.
  out.k ??= CUSTOMER_INK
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
  // 6–8 office: pressed shirts, dark trousers.
  { h: 0x241c22, H: 0x16101a, x: 0xb4d2ee, X: 0x7f9fc4, v: 0x34363f, V: 0x22232a, u: 0x2a3a6a, U: 0x1b2648 },
  { h: 0x4a2e22, H: 0x2e1c14, x: 0xf4d0d0, X: 0xcc9c9e, v: 0x2a2f45, V: 0x1b1f30, s: 0xf0c49a, S: 0xcf9a6e, u: 0x8a2a3a, U: 0x601c28 },
  { h: 0x1c1620, H: 0x100c14, x: 0xf2efe6, X: 0xc8c2b2, v: 0x4a4038, V: 0x302a24, s: 0xd9a27a, S: 0xb57c56, u: 0x2f6a4a, U: 0x1f4a33 },
  // 9–11 students: white shirt, school shorts, a bag of their own colour.
  { h: 0x221a20, H: 0x140f14, x: 0xffffff, X: 0xd6d0c6, v: 0x24315e, V: 0x172042, u: 0x3d6fc4, U: 0x27488a },
  { h: 0x3a2620, H: 0x241612, x: 0xffffff, X: 0xd6d0c6, v: 0x2a2a30, V: 0x18181c, u: 0xd9473b, U: 0xa8302b, s: 0xe8b48a, S: 0xc48a62 },
  { h: 0x2a2026, H: 0x181216, x: 0xfdfbf2, X: 0xd2cbb8, v: 0xa8884e, V: 0x7c6236, u: 0x5f9e4a, U: 0x3f7232 },
  // 12–13 locals: faded, comfortable.
  { h: 0x8c8a88, H: 0x5e5c5a, x: 0xa4a876, X: 0x787c52, v: 0x6a4e3a, V: 0x4a3626, s: 0xd8a07a, S: 0xb47e58 },
  { h: 0x2e2430, H: 0x1c1620, x: 0xb6b0a6, X: 0x8a857c, v: 0x3e5a88, V: 0x2a3e62, s: 0xc98a62, S: 0xa36a48 },
  // 14–15 family adults: warm weekend colours.
  { h: 0x3a2620, H: 0x241612, x: 0xf08a6a, X: 0xc4654a, v: 0x4a6a9a, V: 0x334c72 },
  { h: 0x1c1620, H: 0x100c14, x: 0xb69ad8, X: 0x8a70b0, v: 0x3a3450, V: 0x26223a, s: 0xe8b48a, S: 0xc48a62 },
].map(outfit)

/** Kids walking with a family: bright tees and shorts. */
export const CHILD_OUTFITS: readonly Palette[] = [
  { h: 0x2e2430, H: 0x1c1620, x: 0xffd447, X: 0xe0a92a, v: 0x3d6fc4, V: 0x27488a },
  { h: 0x4a2e22, H: 0x2e1c14, x: 0x78c24a, X: 0x3f8a3a, v: 0xd9473b, V: 0xa8302b },
  { h: 0x1c1620, H: 0x100c14, x: 0xf08cb4, X: 0xc9638e, v: 0x5a4a8a, V: 0x3e3366, s: 0xe8b48a, S: 0xc48a62 },
].map(outfit)

// ---------- visitors ----------

/** Special visitors who bring a boost: dressed for the job, one prop each so they read at a glance. */
export const VISITOR_OUTFITS = {
  // Food reviewer: black tee, jeans.
  reviewer: outfit({ h: 0x1c1620, H: 0x100c14, x: 0x2a2a30, X: 0x18181c, v: 0x3e5a88, V: 0x2a3e62 }),
  // Tour guide: bright polo, khaki.
  guide: outfit({ h: 0x4a2e22, H: 0x2e1c14, x: 0xffd447, X: 0xe0a92a, v: 0xa8884e, V: 0x7c6236 }),
  // Neighbour auntie: floral pink, sarong.
  auntie: outfit({ h: 0x8c8a88, H: 0x5e5c5a, x: 0xf08cb4, X: 0xc9638e, v: 0x6b4a8a, V: 0x4a3366, s: 0xe8b48a, S: 0xc48a62 }),
  // Delivery rider: green jacket.
  rider: outfit({ h: 0x221a20, H: 0x140f14, x: 0x2fb35a, X: 0x1f8040, v: 0x2a2f45, V: 0x1b1f30 }),
} satisfies Record<string, Palette>

export type VisitorProp = 'camera' | 'flag' | 'ladle' | 'box'

/** Held props, drawn over the visitor's hands. Art pixels (PAL). */
export const VISITOR_PROPS: Record<VisitorProp, Sprite> = {
  camera: sprite(['.kkk....', 'kkkkkkk.', 'keeEeek.', 'keEwEek.', 'keeEeek.', 'kkkkkkk.']),
  flag: sprite(['k.......', 'krrrr...', 'krrrrr..', 'kyyyy...', 'k.......', 'k.......', 'k.......', 'k.......']),
  ladle: sprite(['..k.....', '..e.....', '..e.....', '..e.....', '.keek...', 'keeeek..', '.kEEk...']),
  box: sprite(['kkkkkkkk', 'kggggggk', 'kgwwwwgk', 'kggggggk', 'kGGGGGGk', 'kkkkkkkk']),
}

// ---------- emotes ----------

/** Speech bubble behind the boxed emotes; drawn at EMOTE_DRAW. */
export const EMOTE_BUBBLE: Sprite = sprite([
  '....kkkkkkkkkk....',
  '..kkwwwwwwwwwwkk..',
  '.kwwwwwwwwwwwwwwk.',
  '.kwwwwwwwwwwwwwwk.',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  'kwwwwwwwwwwwwwwwwk',
  '.kwwwwwwwwwwwwwwk.',
  '.kwwwwwwwwwwwwwwk.',
  '..kkwwwwwwwwwwkk..',
  '....kkkkwwkkkk....',
  '.......kwwk.......',
  '.......kwk........',
  '.......kk.........',
])

/** Emotes are hand-drawn at about 1.6x the old 11px bubble, so they are drawn at this scale. */
export const EMOTE_DRAW = 0.75

export type Emote = 'dots' | 'heart' | 'excl' | 'note' | 'anger' | 'sweat'

/** Each icon is a full EMOTE_BUBBLE-sized frame, drawn at 0,0 over the bubble (when it has one). */
export const EMOTES: Record<Emote, { icon: Sprite; bubble: boolean }> = {
  dots: {
    bubble: true,
    icon: sprite([
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '....kk..kk..kk....',
      '....kk..kk..kk....',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
    ]),
  },
  heart: {
    bubble: true,
    icon: sprite([
      '..................',
      '..................',
      '..................',
      '..................',
      '......kk..kk......',
      '.....krrkkrrk.....',
      '....kr.rrrrrrk....',
      '....krrrrrrrrk....',
      '....krrrrrrrrk....',
      '.....krrrrrrk.....',
      '......krrrrk......',
      '.......krrk.......',
      '........kk........',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
    ]),
  },
  excl: {
    bubble: true,
    icon: sprite([
      '..................',
      '..................',
      '..................',
      '........kk........',
      '.......krrk.......',
      '.......krrk.......',
      '.......krrk.......',
      '.......krrk.......',
      '.......krrk.......',
      '........kk........',
      '........kk........',
      '.......krrk.......',
      '........kk........',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
    ]),
  },
  note: {
    bubble: true,
    icon: sprite([
      '..................',
      '..................',
      '..................',
      '.........k........',
      '.........kk.......',
      '.........kkk......',
      '.........k.kk.....',
      '.........k..k.....',
      '.........k..k.....',
      '......kkkk........',
      '.....kkkkk........',
      '.....kkkkk........',
      '......kkk.........',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
      '..................',
    ]),
  },
  anger: {
    bubble: false,
    icon: sprite([
      '.....k....kk......',
      '....krk..krk......',
      '....kRrk.krk......',
      '.....krk.krR..kk..',
      '.....krk.krrkkRrk.',
      '.kkkRrrk..krrrrk..',
      '.krrrrk....kkkk...',
      '..kkkk............',
      '............kkkk..',
      '...kkkk....krrrrk.',
      '..krrrrk..krrRkkk.',
      '.krRkkrrk.krk.....',
      '..kk..Rrk.krk.....',
      '......krk.krRk....',
      '......krk..krk....',
      '......kk....k.....',
      '..................',
      '..................',
      '..................',
    ]),
  },
  sweat: {
    bubble: false,
    icon: sprite([
      '.........k........',
      '........kk........',
      '.......kuuk.......',
      '.......kuuk.......',
      '......kuuuuk......',
      '......kuuuuk......',
      '.....kuwuuuuk.....',
      '.....kuwuuuuk.....',
      '....kuwuuuuuUk....',
      '....kuwuuuuuUk....',
      '....kuuuuuuuUk....',
      '....kUuuuuwuUk....',
      '.....kUuuuuUk.....',
      '......kUUUUk......',
      '.......kkkk.......',
      '..................',
      '..................',
      '..................',
      '..................',
    ]),
  },
}

/** Order bubble over a waiting customer; 'o' is the ring, recoloured while their dish cooks. */
export const ORDER_BUBBLE: Sprite = sprite([
  '........kkkkkkkk........',
  '......kkooooooookk......',
  '....kkooooooooooookk....',
  '...kooooowwwwwwoooook...',
  '..kooowwwwwwwwwwwwoook..',
  '.kooowwwwwwwwwwwwwwoook.',
  '.koowwwwwwwwwwwwwwwwook.',
  'kooowwwwwwwwwwwwwwwwoook',
  'koowwwwwwwwwwwwwwwwwwook',
  'koowwwwwwwwwwwwwwwwwwook',
  'koowwwwwwwwwwwwwwwwwwook',
  'koowwwwwwwwwwwwwwwwwwook',
  'koowwwwwwwwwwwwwwwwwwook',
  'kooowwwwwwwwwwwwwwwwoook',
  '.koowwwwwwwwwwwwwwwwook.',
  '.kooowwwwwwwwwwwwwwoook.',
  '..kooowwwwwwwwwwwwoook..',
  '...koooowwwwwwwwooook...',
  '....kkooooooooooookk....',
  '......kooooooooook......',
  '.......kkkkoookkk.......',
  '..........kook..........',
  '..........kok...........',
  '..........kk............',
])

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
/** The vendor's drawn sheet: its own size, counter row and offset from the code-drawn frame. */
export const VENDOR_SHEET = rim
export const AUNTIE_SHEET = auntieSheet

/** Point-in-triangle mask, tested at pixel centres. */
const tri =
  (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): Mask =>
  (x, y) => {
    const px = x + 0.5
    const py = y + 0.5
    const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by)
    const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy)
    const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay)
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
  }

/** The vendor's narrow, boyish shoulders. */
const VENDOR_SHIRT = (x: number, y: number): boolean => y >= 16 && Math.abs(x + 0.5 - 12) <= (y === 16 ? 4 : 5)
/** The auntie is broader and rounder through the shoulders. */
const AUNTIE_BLOUSE = (x: number, y: number): boolean => y >= 16 && Math.abs(x + 0.5 - 12) <= (y === 16 ? 5 : 6)

/** Cream shirt with a small V at the neck, red apron with stitched bib and pocket. */
function vendorTorso(g: Grid): void {
  part(g, (p) => {
    fill(p, VENDOR_SHIRT, 'p', 'P', 'w')

    // Open collar and a tiny dark undershirt notch keep the neckline readable at 1×.
    for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [11, 17], [12, 17]])
      p[y][x] = y === 16 ? 'S' : 's'
    p[17][10] = p[17][13] = 'w'
    p[18][11] = 'P'
    p[18][12] = 'p'

    // Apron straps, with warm brass fasteners as a strong visual signature.
    for (let y = 16; y <= 18; y++) {
      p[y][8 + (y > 17 ? 1 : 0)] = 'r'
      p[y][15 - (y > 17 ? 1 : 0)] = 'R'
    }
    p[19][9] = p[19][14] = 'Y'
    p[20][9] = p[20][14] = 'y'

    // Bib and apron body.
    fill(p, both(box(8, 19, 15, 30), (x, y) => y >= 20 || (x >= 9 && x <= 14)), 'r', 'R')
    p[19][10] = p[19][13] = 'r'
    p[20][10] = p[20][13] = 'r'

    // A small outlined utility pocket with a pale stitch and utensil glint.
    for (let x = 10; x <= 13; x++) {
      p[21][x] = 'R'
      p[23][x] = 'R'
    }
    p[22][10] = p[22][13] = 'R'
    p[22][11] = 'r'
    p[22][12] = 'r'
    p[21][11] = 'w'
    p[21][12] = 'p'
    p[23][11] = 'R'
    p[23][12] = 'R'
  })
}

/**
 * The auntie hired with the waiter: a pink floral blouse (shirt keys, swapped to pink by
 * AUNTIE_SWAP), round neckline, a green apron with a white frill along the bib.
 */
function auntieTorso(g: Grid): void {
  part(g, (p) => {
    fill(p, AUNTIE_BLOUSE, 'x', 'X', 'z')

    // Rounded neckline and a small warm collar under the chin.
    for (const [x, y] of [[10, 16], [11, 16], [12, 16], [13, 16], [10, 17], [11, 17], [12, 17], [13, 17]])
      p[y][x] = y === 16 ? 'S' : 's'
    p[18][11] = 'p'
    p[18][12] = 'P'

    // Larger flower motifs on the sleeves: these remain visible above the counter.
    const flower = (cx: number, cy: number): void => {
      if ('xXz'.includes(p[cy]?.[cx] ?? '.')) p[cy][cx] = 'Y'
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const x = cx + dx, y = cy + dy
        if ('xXz'.includes(p[y]?.[x] ?? '.')) p[y][x] = 'w'
      }
    }
    flower(7, 18)
    flower(16, 18)
    // Tiny leaf pixels remain visible just outside the apron edge.
    if ('xXz'.includes(p[19][6])) p[19][6] = 'g'
    if ('xXz'.includes(p[19][17])) p[19][17] = 'G'

    // Green apron straps sit over the blouse and end in gold buttons.
    for (let y = 17; y <= 19; y++) {
      p[y][9] = y === 19 ? 'G' : 'g'
      p[y][14] = y === 19 ? 'G' : 'g'
    }
    p[19][9] = p[19][14] = 'Y'
    p[20][9] = p[20][14] = 'y'

    // Bib and body, with a frilled top edge and a distinct front pocket.
    fill(p, both(box(7, 19, 16, 30), (x, y) => y >= 20 || (x >= 9 && x <= 14)), 'g', 'G')
    for (let x = 9; x <= 14; x++) p[19][x] = x % 2 ? 'w' : 'p'
    for (let x = 10; x <= 13; x++) {
      p[21][x] = 'G'
      p[23][x] = 'G'
    }
    p[22][10] = p[22][13] = 'G'
    p[22][11] = 'g'
    p[22][12] = 'g'
    p[21][11] = 'y'
    p[21][12] = 'Y'
  })
}

/** Pink blouse for the auntie; her torso and sleeves are drawn in the shirt keys. */
export const AUNTIE_SWAP: Palette = { x: 0xf08cb4, X: 0xc9638e, z: 0xf8b4cf }

/** Headband tails on the right of the head, flapping between two shapes. */
const HEADBAND_KNOT = [
  ['.kk...', 'kwwkk.', 'kwpwwk', '.kkpwk', '...kk.'],
  ['.kk.k.', 'kwwkwk', 'kwpwpk', '.kkkk.', '......'],
]

/**
 * The vendor: a messy mop of dark brown hair sticking up past a white headband, a tuft
 * flicking out on the left, a little teal clip holding the fringe off one eye.
 */
const VENDOR_HEAD = (() => {
  const g = blank(CHAR_W, HEAD_H)
  const crown = both(ellipse(12, 9, 8.3, 7.4), above(12))
  const spikes = any(tri(6, 6, 8.5, 0.8, 11, 5), tri(10, 4.5, 13.5, 0.7, 15.5, 4.5), tri(14.5, 5, 17.5, 1.8, 18.5, 6.5))
  const tufts = any(tri(5.5, 5, 1.2, 8.5, 5.5, 10), tri(5, 9, 2.6, 13, 6.2, 12))
  const hair = any(crown, spikes, tufts)
  fill(g, hair, 'a', 'A', 'l')
  // Messy fringe: locks hang to different depths, clear of the eyes.
  const fringe = bangs(5, [12, 10, 8, 9, 7, 6, 8, 7, 6, 7, 9, 8, 10, 12])
  fill(g, both(FACE_FRONT, (x, y) => y >= (fringe[x] ?? COVER)), 's', 'S')
  // Strands: darker lines between the spikes.
  for (const [x, y] of [[10, 3], [10, 4], [14, 3], [14, 4], [7, 8], [12, 7], [16, 8]]) if ('al'.includes(g[y][x])) g[y][x] = 'A'
  // Headband across the hair, on the head only (the tufts stick out past it).
  for (let x = 4; x <= 19; x++) {
    if ('aAl'.includes(g[5][x])) g[5][x] = 'w'
    if ('aAl'.includes(g[6][x])) g[6][x] = 'p'
  }
  // Teal clip in the fringe over the left eye.
  g[7][6] = g[7][7] = 'n'
  g[8][7] = 'N'
  hairShadow(g, 'aAl')
  return neck(outline(g), 10)
})()

/**
 * The auntie: hair swept back from a side parting into a round bun on top, a red
 * flower pinned to it, a streak of grey at the temple, small gold earrings.
 */
const AUNTIE_HEAD = (() => {
  // The bun is its own inked part, so the head's outline separates it from the hair below.
  const bunG = blank(CHAR_W, HEAD_H)
  // A wider, slightly asymmetric bun creates a recognisable auntie silhouette at 1×.
  fill(bunG, any(ellipse(12, 3.5, 4.8, 3.1), ellipse(15, 4.5, 2.5, 2.2)), 'h', 'H', 'j')
  for (const [x, y] of [[9, 2], [10, 1], [12, 2], [14, 2], [15, 3], [13, 4]]) bunG[y][x] = 'H'
  bunG[2][11] = 'j'
  const g = blank(CHAR_W, HEAD_H)
  fill(g, both(ellipse(12, 9.6, 8.2, 6.9), above(10)), 'h', 'H', 'j')
  // Combed back from a parting on the left: strands fan out from it.
  const sweep = bangs(5, [10, 8, 7, 7, 6, 6, 6, 7, 7, 7, 8, 8, 10, 11])
  fill(g, both(FACE_FRONT, (x, y) => y >= (sweep[x] ?? COVER)), 's', 'S')
  for (const [x, y] of [[9, 4], [9, 5], [12, 4], [13, 5], [15, 5], [16, 6], [7, 6]]) if ('hj'.includes(g[y][x])) g[y][x] = 'H'
  // A little grey at the left temple.
  for (const [x, y] of [[5, 8], [6, 7]]) if ('hHj'.includes(g[y][x])) g[y][x] = 'e'
  // Ears with gold studs.
  for (const [x, c] of [[4, 's'], [19, 'S']] as const) {
    g[11][x] = g[12][x] = c
    g[13][x] = 'Y'
  }
  hairShadow(g)
  const out = outline(bunG)
  stamp(out, rows(outline(g)), 0, 0)
  neck(out, 10)
  // Signature hibiscus: layered red petals, a yellow centre and two green leaves.
  for (const [x, y, c] of [
    [17, 0, 'r'], [16, 1, 'r'], [17, 1, 'r'], [18, 1, 'r'],
    [15, 2, 'R'], [16, 2, 'r'], [17, 2, 'y'], [18, 2, 'r'], [19, 2, 'R'],
    [16, 3, 'R'], [17, 3, 'r'], [18, 3, 'R'],
    [16, 4, 'G'], [18, 4, 'g'],
  ] as const) out[y][x] = c
  for (const [x, y] of [[17, 0], [15, 1], [19, 1], [14, 2], [20, 2], [15, 3], [19, 3], [17, 5]])
    if (out[y][x] === '.') out[y][x] = 'k'
  return out
})()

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

/**
 * Poses for the vendor. Hands are in body rows; anything below row 22 sits behind
 * the counter, so arms that should read come up above it.
 */
function vendorPose(anim: VendorAnim, i: number): VendorPose {
  const f = i % VENDOR_FRAMES
  switch (anim) {
    case 'idle':
      return { bob: f === 1 || f === 2 ? 1 : 0, hands: HANDS_DOWN, blink: f === 3 }
    case 'walk':
      // Arms swing against each other, the body dips on the passing frames.
      return {
        bob: f % 2,
        hands: [[[6, 21], [4, 23], [3, 24], [4, 23]][f] as Hand, [[19, 24], [18, 23], [16, 21], [18, 23]][f] as Hand],
      }
    case 'cook':
      // Right hand on the wok handle (see wokFrame), left hand stirring.
      return { bob: 0, hands: [f % 2 ? [8, 21] : [10, 22], [WOK_X + 1, WOK_Y[f] + 1]], mood: 'neutral' }
    case 'serve': {
      // Lifts the plate to chest height, clear of the face, and holds it out.
      const y = [22, 21, 20, 20][f]
      return { bob: f === 3 ? 1 : 0, hands: [[7, y], [15, y]], plate: true, mood: 'happy' }
    }
    case 'cheer':
      return {
        bob: f % 2 ? 0 : -1,
        hands: ([[[1, 6], [21, 6]], [[2, 10], [20, 10]], [[1, 6], [21, 6]], [[2, 10], [21, 5]]] as [Hand, Hand][])[f],
        mood: 'excited',
      }
    case 'wave':
      // Hand swings across from the wrist.
      return { bob: 0, hands: [[4, 25], ([[21, 6], [22, 8], [21, 6], [20, 8]] as Hand[])[f]], mood: 'happy', blink: false }
  }
}

/** The auntie's own manner: hands folded at rest, claps when cheering, a small wave by her cheek. */
function auntiePose(anim: VendorAnim, i: number): VendorPose {
  const f = i % VENDOR_FRAMES
  switch (anim) {
    case 'idle':
      return { bob: f === 1 || f === 2 ? 1 : 0, hands: [[9, 21], [13, 21]], blink: f === 2 }
    case 'cheer': {
      const shut = f % 2 === 1
      return { bob: shut ? 0 : -1, hands: shut ? [[10, 18], [12, 18]] : [[6, 17], [16, 17]], mood: 'excited' }
    }
    case 'wave':
      return { bob: 0, hands: [[9, 21], ([[19, 10], [20, 9], [19, 10], [18, 9]] as Hand[])[f]], mood: 'happy' }
    default:
      return vendorPose(anim, i)
  }
}

/** Arm from shoulder to hand: sleeve near the shoulder, skin beyond, a round hand. */
function vendorArm(g: Grid, sx: number, h: Hand, sleeve: string, sleeveShade: string, sleeveLen = 0.3): void {
  const [hx, hy] = h
  part(g, (p) => {
    limb(p, sx, 17, hx, hy - 1, (t) => (t < sleeveLen ? sleeve : 's'), (t) => (t < sleeveLen ? sleeveShade : 'S'))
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

/** One frame of the vendor or auntie. Cached; the same spec always returns the same object. */
export function vendorFrame(spec: VendorSpec): Sprite {
  const auntie = spec.who === 'auntie'
  const key = `${spec.who ?? 'vendor'}:${spec.anim}:${spec.frame % VENDOR_FRAMES}:${spec.mood ?? ''}`
  const hit = vendorCache.get(key)
  if (hit) return hit
  {
    // Both are drawn sheets (VENDOR_SHEET, AUNTIE_SHEET); faces are drawn in, so the mood is not used.
    const sheet = auntie ? auntieSheet : rim
    const f = spec.frame % VENDOR_FRAMES
    const blink = (auntie ? auntiePose('idle', f) : vendorPose('idle', f)).blink
    const col = spec.anim === 'idle' && blink ? 'blink' : spec.anim
    const s: Sprite = { w: sheet.w, h: sheet.h, rows: sheet.frames[col][f], pal: sheet.palette }
    vendorCache.set(key, s)
    return s
  }
  const p = auntie ? auntiePose(spec.anim, spec.frame) : vendorPose(spec.anim, spec.frame)
  const upper = blank(VENDOR_W, VENDOR_H + 1)

  if (auntie) auntieTorso(upper)
  else vendorTorso(upper)
  const head = (auntie ? AUNTIE_HEAD : VENDOR_HEAD).map((r) => [...r])
  if (!auntie) stamp(head, HEADBAND_KNOT[spec.frame % 2], 18, 4)
  faceFront(head, spec.mood ?? p.mood ?? 'happy', p.blink ?? false, null)
  // She always has a bit of colour in her cheeks.
  if (auntie) for (const x of [6, 17]) if (head[EYE_Y + 3][x] === 's') head[EYE_Y + 3][x] = 'c'
  stamp(upper, rows(head), 0, 0)
  if (auntie) {
    vendorArm(upper, 4, p.hands[0], 'x', 'X', 0.4)
    vendorArm(upper, 18, p.hands[1], 'x', 'X', 0.4)
  } else {
    vendorArm(upper, 4, p.hands[0], 'p', 'P')
    vendorArm(upper, 18, p.hands[1], 'p', 'P')
  }
  if (p.plate) stamp(upper, PLATE, 6, p.hands[0][1] - 3)

  // Bob within the fixed frame: shift everything, keeping the size.
  const out = blank(VENDOR_W, VENDOR_H)
  stamp(out, rows(upper), 0, p.bob + 1)
  const s: Sprite = { w: VENDOR_W, h: VENDOR_H, rows: rows(out) }
  vendorCache.set(key, s)
  return s
}

// ---------- child ----------

/** A small kid who tags along with a family, 16×21 on the same grid as the adults. */
export const CHILD_W = 16
export const CHILD_H = 21

export type ChildAnim = 'idle' | 'walk' | 'peek'
export type ChildHair = 'tuft' | 'pigtails'
export const CHILD_HAIRS: readonly ChildHair[] = ['tuft', 'pigtails']
export const CHILD_FPS: Record<ChildAnim, number> = { idle: 4, walk: 10, peek: 4 }

interface ChildPose {
  bob: number
  headDx: number
  /** Lift of the left and right foot. */
  lift: readonly [number, number]
}

const CHILD_POSES: Record<ChildAnim, readonly Partial<ChildPose>[]> = {
  idle: [{}, {}, { bob: 1 }, { bob: 1 }],
  walk: [{ lift: [1, 0] }, { lift: [1, 0], bob: 1 }, { lift: [0, 1] }, { lift: [0, 1], bob: 1 }],
  peek: [{}, { headDx: -1 }, { headDx: -1 }, {}, { headDx: 1 }, { headDx: 1 }],
}

export function childFrameCount(anim: ChildAnim): number {
  return CHILD_POSES[anim].length
}

export interface ChildSpec {
  view: View
  anim: ChildAnim
  frame: number
  mood: Mood
  hair: ChildHair
  blink?: boolean
}

const CHILD_HEAD = ellipse(8, 6.5, 5.6, 5.4)

function childHead(view: View, hair: ChildHair, mood: Mood, blink: boolean): Grid {
  const g = blank(CHILD_W, 13)
  const side = view === 'left' || view === 'right'
  const hairMask: Mask =
    view === 'back' ? both(CHILD_HEAD, above(9)) : side ? any(both(CHILD_HEAD, above(4)), both(CHILD_HEAD, (x) => x >= 9)) : both(CHILD_HEAD, above(4))
  fill(g, CHILD_HEAD, 's', 'S')
  fill(g, hairMask, 'h', 'H')
  if (hair === 'tuft') g[0][8] = g[1][8] = 'h'
  else {
    // Pigtails tied with red, either side of the head (one shows from the side).
    const tails: [number, number][] = side ? [[13, 6], [14, 7]] : [[1, 6], [1, 7], [14, 6], [14, 7]]
    for (const [x, y] of tails) g[y][x] = 'h'
    if (!side) g[5][2] = g[5][13] = 'r'
    else g[5][13] = 'r'
  }
  if (view !== 'back') {
    const happy = mood === 'happy' || mood === 'excited'
    // Open eyes are two pixels tall; shut or smiling ones a single line.
    for (const x of side ? [4] : [5, 10]) {
      if (!blink && !happy) g[7][x] = 'k'
      g[8][x] = blink || happy ? 'k' : 'i'
    }
    if (side) {
      g[10][4] = happy ? 'R' : 'k'
      g[9][6] = 'c'
    } else {
      g[10][7] = 'k'
      g[10][8] = happy ? 'R' : 'k'
      g[9][3] = g[9][12] = 'c'
    }
  }
  for (let y = 1; y < g.length; y++) for (let x = 0; x < CHILD_W; x++) if (g[y][x] === 's' && 'hH'.includes(g[y - 1][x])) g[y][x] = 'S'
  return outline(g)
}

function drawChild({ view, anim, frame, mood, hair, blink = false }: ChildSpec): string[] {
  const p: ChildPose = { bob: 0, headDx: 0, lift: [0, 0], ...CHILD_POSES[anim][frame % CHILD_POSES[anim].length] }
  const side = view === 'left' || view === 'right'
  const g = blank(CHILD_W, CHILD_H)
  // Legs.
  if (side)
    part(g, (q) => {
      for (const [x, l, c] of [[8, p.lift[1], 'S'], [6, p.lift[0], 's']] as const) {
        const dx = l ? -1 : 0
        fill(q, box(x + dx, 17, x + dx + 1, 18 - l), c)
        for (let sx = x + dx - 1; sx <= x + dx + 1; sx++) q[19 - l][sx] = 'e'
      }
    })
  else
    for (const [x, l] of [[5, p.lift[0]], [9, p.lift[1]]] as const)
      part(g, (q) => {
        fill(q, box(x, 17, x + 1, 18 - l), 's', 'S')
        fill(q, box(x - (x < 8 ? 1 : 0), 19 - l, x + (x < 8 ? 1 : 2), 19 - l), 'e', 'E')
      })
  // Body and arms.
  part(
    g,
    (q) => {
      fill(q, side ? box(5, 11, 10, 15) : any(box(4, 12, 11, 15), box(5, 11, 10, 11)), 'x', 'X', 'z')
      fill(q, side ? box(5, 16, 10, 16) : box(4, 16, 11, 16), 'v', 'V')
      if (side) limb(q, 7, 12, 7 + (p.lift[0] ? -1 : p.lift[1] ? 1 : 0), 14, () => 'x', () => 'X')
      else
        for (const x of [2, 12]) {
          limb(q, x, 12, x, 14, () => 'x', () => 'X')
          q[15][x] = 's'
          q[15][x + 1] = 'S'
        }
    },
    0,
    p.bob,
  )
  const head = childHead(side ? 'left' : view, hair, mood, blink)
  stamp(g, rows(head), p.headDx, p.bob)
  return rows(g)
}

const childCache = new Map<string, Sprite>()

/** One frame of the child. Cached like customerFrame. */
export function childFrame(spec: ChildSpec): Sprite {
  const key = `${spec.view}:${spec.anim}:${spec.frame}:${spec.mood}:${spec.hair}:${spec.blink ? 1 : 0}`
  const hit = childCache.get(key)
  if (hit) return hit
  const r = spec.view === 'right' ? flipRows(drawChild({ ...spec, view: 'left' })) : drawChild(spec)
  const out: Sprite = { w: CHILD_W, h: CHILD_H, rows: r }
  childCache.set(key, out)
  return out
}

