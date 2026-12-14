/**
 * The opening story: five short scenes told one sentence at a time, before a new game.
 * Pure data and helpers, no DOM, so the order and timing can be tested.
 */
import type { I18nKey } from '../ui/i18n'

export type StoryImage = 'dream' | 'setback' | 'together'
export type StoryMood = 'warm' | 'soft'

/**
 * Where the camera looks on the 3:2 illustration, as fractions of the room left over once
 * the image covers the frame: x 0 = left edge in view, 1 = right edge in view.
 */
export interface Camera {
  x: number
  y: number
  /** Zoom on top of "cover"; 1 is no zoom. */
  zoom: number
}

/** Small animated touches laid over the illustration, positioned in fractions of the image. */
export type Fx =
  | { kind: 'steam'; x: number; y: number }
  | { kind: 'glow'; x: number; y: number; size: number; color?: 'warm' | 'gold' }
  | { kind: 'sparkle'; x: number; y: number; delay: number }

export interface StoryLine {
  key: I18nKey
  /** Seconds the line stays up before the story moves on by itself. */
  sec: number
}

export interface Scene {
  id: 'dream' | 'setback' | 'alone' | 'cart' | 'journey'
  /** Null is the title card over the live shop. */
  image: StoryImage | null
  from: Camera
  to: Camera
  fx: readonly Fx[]
  /** Seconds of picture before the first line appears. */
  leadSec: number
  lines: readonly StoryLine[]
  mood: StoryMood
  /** Desaturated, with a darker edge, for the sad beats. */
  muted?: boolean
}

/** The title card holds this long before the start button starts to pulse. */
export const TITLE_SEC = 9
/** Dip to black between scenes. */
export const FADE_SEC = 0.6

const still: Camera = { x: 0.5, y: 0.5, zoom: 1 }

export const SCENES: readonly Scene[] = [
  {
    id: 'dream',
    image: 'dream',
    from: { x: 0.42, y: 0.55, zoom: 1 },
    to: { x: 0.48, y: 0.5, zoom: 1.1 },
    fx: [
      { kind: 'steam', x: 0.45, y: 0.6 },
      { kind: 'steam', x: 0.62, y: 0.43 },
      { kind: 'glow', x: 0.26, y: 0.39, size: 0.16 },
    ],
    leadSec: 1.5,
    lines: [{ key: 'storyDream', sec: 7 }],
    mood: 'warm',
  },
  {
    id: 'setback',
    image: 'setback',
    from: { x: 0.9, y: 0.5, zoom: 1.04 },
    to: { x: 0.2, y: 0.5, zoom: 1 },
    fx: [{ kind: 'glow', x: 0.175, y: 0.34, size: 0.12 }],
    leadSec: 1.5,
    lines: [{ key: 'storySetback', sec: 7 }],
    mood: 'soft',
    muted: true,
  },
  {
    id: 'alone',
    image: 'together',
    from: { x: 0.12, y: 0.5, zoom: 1.08 },
    to: { x: 0.22, y: 0.5, zoom: 1.02 },
    fx: [
      { kind: 'glow', x: 0.09, y: 0.37, size: 0.12 },
      { kind: 'glow', x: 0.36, y: 0.5, size: 0.3, color: 'warm' },
    ],
    leadSec: 1.2,
    lines: [
      { key: 'storyAlone1', sec: 5 },
      { key: 'storyAlone2', sec: 5.5 },
    ],
    mood: 'soft',
  },
  {
    id: 'cart',
    image: 'together',
    from: { x: 0.22, y: 0.5, zoom: 1.02 },
    to: { x: 0.95, y: 0.4, zoom: 1 },
    fx: [
      { kind: 'glow', x: 0.09, y: 0.37, size: 0.12 },
      { kind: 'glow', x: 0.6, y: 0.34, size: 0.06, color: 'gold' },
      { kind: 'glow', x: 0.69, y: 0.34, size: 0.06, color: 'gold' },
      { kind: 'glow', x: 0.91, y: 0.34, size: 0.06, color: 'gold' },
      { kind: 'sparkle', x: 0.74, y: 0.12, delay: 0 },
      { kind: 'sparkle', x: 0.55, y: 0.27, delay: 0.7 },
      { kind: 'sparkle', x: 0.95, y: 0.22, delay: 1.3 },
      { kind: 'steam', x: 0.67, y: 0.44 },
    ],
    leadSec: 1,
    lines: [
      { key: 'storyCart1', sec: 5.5 },
      { key: 'storyCart2', sec: 6.5 },
    ],
    mood: 'warm',
  },
  {
    id: 'journey',
    image: null,
    from: still,
    to: still,
    fx: [],
    leadSec: 0,
    lines: [],
    mood: 'warm',
  },
]

/** A place in the story: which scene, and which of its lines is up (-1 while the picture leads in). */
export interface StoryPos {
  scene: number
  line: number
}

export const STORY_START: StoryPos = { scene: 0, line: -1 }

/** The step after `p`: the next line, else the next scene's lead-in, else the end. */
export function nextPos(p: StoryPos): StoryPos | 'end' {
  const sc = SCENES[p.scene]
  if (!sc) return 'end'
  if (p.line + 1 < sc.lines.length) return { scene: p.scene, line: p.line + 1 }
  if (p.scene + 1 < SCENES.length) return { scene: p.scene + 1, line: -1 }
  return 'end'
}

export const isTitle = (p: StoryPos): boolean => SCENES[p.scene]?.image === null

/** Seconds the scene plays when nobody taps: lead-in plus every line (the title card's hold for the last). */
export function sceneSec(sc: Scene): number {
  if (sc.image === null) return TITLE_SEC
  return sc.leadSec + sc.lines.reduce((n, l) => n + l.sec, 0)
}

/** The whole story, untouched, including the fades between scenes. */
export function totalSec(): number {
  return SCENES.reduce((n, sc) => n + sceneSec(sc), 0) + FADE_SEC * (SCENES.length - 1)
}

/** Camera at progress `t` (0..1) through the scene, eased so the pan starts and stops gently. */
export function cameraAt(sc: Scene, t: number): Camera {
  const k = Math.min(1, Math.max(0, t))
  const e = k * k * (3 - 2 * k)
  const mix = (a: number, b: number) => a + (b - a) * e
  return { x: mix(sc.from.x, sc.to.x), y: mix(sc.from.y, sc.to.y), zoom: mix(sc.from.zoom, sc.to.zoom) }
}

/**
 * Size and offset (CSS px) of the 3:2 image so it covers a `fw`×`fh` frame at `cam`'s zoom,
 * with the camera's x/y choosing which part is in view.
 */
export function coverRect(fw: number, fh: number, cam: Camera, aspect = 1.5): { w: number; h: number; x: number; y: number } {
  const base = Math.max(fw / aspect, fh)
  const h = base * cam.zoom
  const w = h * aspect
  return { w, h, x: (fw - w) * cam.x, y: (fh - h) * cam.y }
}
