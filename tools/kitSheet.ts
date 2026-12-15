/**
 * Shared import steps for AI "kit" sheets: pieces laid out in rows on flat magenta, drawn on a
 * 256-cell grid across the image (Gemini's own pixel), usually with 2×2-cell "art pixels".
 *
 * Pieces are found by their magenta gutters, each is split into whole grid cells (the cell size is
 * nudged so the piece holds a whole number of them) and each cell's centre is sampled (per-channel
 * median). Each DOWN×DOWN block of cells then becomes one art pixel by a vote that favours dark
 * colours, so outlines and furrows survive.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'

export type Rgb = [number, number, number]
export interface Pix {
  w: number
  h: number
  /** Row-major; null is transparent. */
  px: (Rgb | null)[]
}
export interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Gemini's grid: this many cells across the image. */
const GRID = 256
/** Grid cells per art pixel, by default. */
const DOWN = 2
/** Dark colours (outlines, furrows) count this much extra in the downscale vote, so thin lines survive. */
const DARK_WEIGHT = 1.6
/** Colours within this RGB distance vote together in the downscale. */
const VOTE_DIST = 28
/** Gaps narrower than this many grid cells do not split a piece: scattered bits (grain, splashes) stay one piece. */
const JOIN_CELLS = 4

export function readImage(path: string): PNG {
  if (path.endsWith('.png')) return PNG.sync.read(readFileSync(path))
  const dir = mkdtempSync(join(tmpdir(), 'kitsheet-'))
  try {
    const png = join(dir, 'src.png')
    execFileSync('sips', ['-s', 'format', 'png', path, '--out', png], { stdio: 'ignore' })
    return PNG.sync.read(readFileSync(png))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export const isMagenta = ([r, g, b]: Rgb) => r > 170 && b > 170 && g < 110
export const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const luma = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b

/** Runs of `has` as [start, end), joining runs closer than `join` and dropping specks. */
function spans(n: number, has: (i: number) => boolean, join: number): [number, number][] {
  const raw: [number, number][] = []
  let start = -1
  for (let i = 0; i <= n; i++) {
    const on = i < n && has(i)
    if (on && start < 0) start = i
    if (!on && start >= 0) {
      raw.push([start, i])
      start = -1
    }
  }
  const out: [number, number][] = []
  for (const r of raw) {
    const last = out[out.length - 1]
    if (last && r[0] - last[1] < join) last[1] = r[1]
    else out.push([r[0], r[1]])
  }
  return out.filter(([a, b]) => b - a > 8)
}

/** Each piece's box on the sheet, row by row, left to right. */
export function findPieces(img: PNG): Box[][] {
  const join = (img.width / GRID) * JOIN_CELLS
  const mag = (x: number, y: number) => {
    const i = (y * img.width + x) * 4
    return isMagenta([img.data[i], img.data[i + 1], img.data[i + 2]])
  }
  const rowHas = (y: number) => {
    for (let x = 0; x < img.width; x++) if (!mag(x, y)) return true
    return false
  }
  return spans(img.height, rowHas, join).map(([y0, y1]) => {
    const colHas = (x: number) => {
      for (let y = y0; y < y1; y++) if (!mag(x, y)) return true
      return false
    }
    return spans(img.width, colHas, join).map(([x0, x1]) => {
      const lineHas = (y: number) => {
        for (let x = x0; x < x1; x++) if (!mag(x, y)) return true
        return false
      }
      let top = y0
      let bottom = y1
      while (top < bottom && !lineHas(top)) top++
      while (bottom > top && !lineHas(bottom - 1)) bottom--
      return { x0, x1, y0: top, y1: bottom }
    })
  })
}

/** Samples a piece into grid cells: the median of each cell's middle half; null where mostly magenta. */
function sampleCells(img: PNG, b: Box, opaque: boolean): Pix {
  const cell = img.width / GRID
  const w = Math.max(1, Math.round((b.x1 - b.x0) / cell))
  const h = Math.max(1, Math.round((b.y1 - b.y0) / cell))
  const cw = (b.x1 - b.x0) / w
  const ch = (b.y1 - b.y0) / h
  const px: (Rgb | null)[] = []
  const med = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1]
  for (let gy = 0; gy < h; gy++) {
    for (let gx = 0; gx < w; gx++) {
      const rs: number[] = []
      const gs: number[] = []
      const bs: number[] = []
      let magenta = 0
      for (let y = Math.floor(b.y0 + (gy + 0.25) * ch); y < Math.ceil(b.y0 + (gy + 0.75) * ch); y++) {
        for (let x = Math.floor(b.x0 + (gx + 0.25) * cw); x < Math.ceil(b.x0 + (gx + 0.75) * cw); x++) {
          const i = (y * img.width + x) * 4
          const c: Rgb = [img.data[i], img.data[i + 1], img.data[i + 2]]
          if (isMagenta(c)) magenta++
          else rs.push(c[0]), gs.push(c[1]), bs.push(c[2])
        }
      }
      px.push(rs.length === 0 || (!opaque && rs.length <= magenta) ? null : [med(rs), med(gs), med(bs)])
    }
  }
  return { w, h, px }
}

/** Shrinks by `down`: each block takes its most-voted colour (dark ones weigh more); transparent if most of it is. */
function downscale(img: Pix, down: number): Pix {
  const w = Math.ceil(img.w / down)
  const h = Math.ceil(img.h / down)
  const px: (Rgb | null)[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const votes: { c: Rgb; n: number }[] = []
      let clear = 0
      let cells = 0
      for (let dy = 0; dy < down; dy++) {
        for (let dx = 0; dx < down; dx++) {
          const sx = x * down + dx
          const sy = y * down + dy
          if (sx >= img.w || sy >= img.h) continue
          cells++
          const c = img.px[sy * img.w + sx]
          if (!c) {
            clear++
            continue
          }
          const n = luma(c) < 90 ? DARK_WEIGHT : 1
          const hit = votes.find((v) => dist(v.c, c) <= VOTE_DIST)
          if (hit) {
            hit.n += n
            if (luma(c) < luma(hit.c)) hit.c = c
          } else votes.push({ c, n })
        }
      }
      if (clear * 2 > cells) px.push(null)
      else px.push(votes.reduce((a, v) => (v.n > a.n ? v : a)).c)
    }
  }
  return { w, h, px }
}

/**
 * One piece at art-pixel size. `opaque` keeps every cell (ground tiles). `down` is grid cells per art
 * pixel: 2 for most kits, 1 for sheets drawn at Gemini's full grid (the HUD kit).
 */
export function piece(img: PNG, b: Box, opaque: boolean, down = DOWN): Pix {
  return downscale(sampleCells(img, b, opaque), down)
}

/** Palette keys; `.` is transparent. */
export const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/** Merges near colours (growing the distance until they fit the keys) into one palette, most used first. */
export function palette(colors: Rgb[]): { pal: Rgb[]; index: (c: Rgb) => number } {
  for (let d = 6; ; d += 2) {
    const pal: { c: Rgb; n: number }[] = []
    for (const c of colors) {
      const hit = pal.find((p) => dist(p.c, c) <= d)
      if (hit) hit.n++
      else pal.push({ c, n: 1 })
    }
    if (pal.length <= KEYS.length) {
      const cs = pal.sort((a, b) => b.n - a.n).map((p) => p.c)
      return { pal: cs, index: (c) => cs.reduce((best, p, i) => (dist(p, c) < dist(cs[best], c) ? i : best), 0) }
    }
  }
}

export const hex = ([r, g, b]: Rgb) => `0x${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`

/** A piece's rows as a char map. */
export function charRows(p: Pix, index: (c: Rgb) => number): string[] {
  return Array.from({ length: p.h }, (_, y) =>
    p.px
      .slice(y * p.w, (y + 1) * p.w)
      .map((c) => (c ? KEYS[index(c)] : '.'))
      .join(''),
  )
}

/** A sprite literal, indented by `indent`. */
export function spriteLiteral(name: string, doc: string, p: Pix, pal: string, index: (c: Rgb) => number, indent: string): string {
  const i2 = indent + '  '
  return `${indent}/** ${doc} */\n${indent}${name}: {\n${i2}w: ${p.w},\n${i2}h: ${p.h},\n${i2}pal: ${pal},\n${i2}rows: [\n${charRows(p, index)
    .map((r) => `${i2}  '${r}',\n`)
    .join('')}${i2}],\n${indent}},\n`
}
