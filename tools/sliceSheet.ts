/**
 * Cuts a character emotion sheet into one image per expression for dialogue scenes.
 *
 *   npm run slice -- chef            # art-src/storytelling/chef.png + chef.layout.json
 *
 * The layout names each cell's rectangle (x, y, w, h in sheet pixels; leave the label text out).
 * The sheet's flat background is keyed out by flood-filling from the crop's top, left and right
 * edges (never the bottom: a half body is cut there). Effects whose middle falls in a neighbour's
 * cell are dropped. Every cell should have the same size, so the faces line up. Written as
 * lossless WebP to src/assets/storytelling/characters/<char>/<expression>.webp.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PNG } from 'pngjs'

type Rect = [x: number, y: number, w: number, h: number]
interface Layout {
  /** Colour distance (0..441) still counted as background. */
  tolerance?: number
  /** Opaque islands smaller than this many pixels are dropped as specks. */
  minArea?: number
  /** Extra sheet pixels cropped left and right of each cell, so effects that spill out are kept. */
  margin?: number
  /** The panel holding the cells; crops never cross its border. */
  bounds?: Rect
  /**
   * Whole-number nearest-neighbour enlargement of every output. Painted sheets are not on a clean
   * pixel grid, so the browser scales them smoothly; shrinking a big sharp copy keeps edges crisp
   * where stretching a small one would either blur (smooth) or break up unevenly (pixelated).
   */
  upscale?: number
  /**
   * For sheets that already have a transparent background: pixels less opaque than this (0..255)
   * count as background, which drops soft glows, and the rest become fully opaque.
   * Without it the background colour is keyed out by flood fill.
   */
  alphaMin?: number
  cells: Record<string, Rect>
}

const ROOT = resolve(import.meta.dirname, '..')

/** Background pixels reachable from the top, left and right edges, as a mask. */
export function keyBackground(png: PNG, tolerance: number): Uint8Array {
  const { width: w, height: h, data } = png
  const bg = new Uint8Array(w * h)
  const at = (i: number) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]
  // The background colour: the median of the top, left and right edges, so a stray sparkle
  // in a corner, or paper texture, can't throw it off.
  const edge: number[][] = []
  for (let x = 0; x < w; x++) edge.push(at(x))
  for (let y = 1; y < h; y++) edge.push(at(y * w), at(y * w + w - 1))
  const median = (c: number) => edge.map((p) => p[c]).sort((a, b) => a - b)[edge.length >> 1]
  const ref = [median(0), median(1), median(2)]
  const near = (i: number, tol: number) => {
    const [r, g, b] = at(i)
    return Math.hypot(r - ref[0], g - ref[1], b - ref[2]) <= tol
  }
  const stack: number[] = []
  const seed = (i: number) => {
    if (!bg[i] && near(i, tolerance)) {
      bg[i] = 1
      stack.push(i)
    }
  }
  for (let x = 0; x < w; x++) seed(x)
  for (let y = 0; y < h; y++) {
    seed(y * w)
    seed(y * w + w - 1)
  }
  while (stack.length) {
    const i = stack.pop()!
    const x = i % w
    const y = (i - x) / w
    if (x > 0) seed(i - 1)
    if (x < w - 1) seed(i + 1)
    if (y > 0) seed(i - w)
    if (y < h - 1) seed(i + w)
  }
  // One more ring of soft edge pixels, so no cream halo is left around the outline.
  const halo: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) continue
    const x = i % w
    const touches = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || bg[i - w] || bg[i + w]
    if (touches && near(i, tolerance * 2)) halo.push(i)
  }
  for (const i of halo) bg[i] = 1
  return bg
}

/**
 * Marks as background every opaque island that is a speck (noise, label ink) or that belongs to a
 * neighbour: its middle lies outside `own` (the cell proper, inside the margin we cropped with), or
 * it is a small piece cut off by the crop's side.
 * The largest island is the character and always stays.
 */
export function dropStrays(bg: Uint8Array, w: number, h: number, own: Rect, minArea: number): void {
  const seen = new Uint8Array(w * h)
  const islands: { px: number[]; cx: number; cy: number; side: boolean }[] = []
  for (let start = 0; start < w * h; start++) {
    if (bg[start] || seen[start]) continue
    const px: number[] = []
    const stack = [start]
    seen[start] = 1
    let x0 = w
    let x1 = 0
    let y0 = h
    let y1 = 0
    while (stack.length) {
      const i = stack.pop()!
      px.push(i)
      const x = i % w
      const y = (i - x) / w
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
          const j = ny * w + nx
          if (!bg[j] && !seen[j]) {
            seen[j] = 1
            stack.push(j)
          }
        }
    }
    islands.push({ px, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, side: x0 === 0 || x1 === w - 1 })
  }
  if (!islands.length) return
  const body = islands.reduce((a, b) => (b.px.length > a.px.length ? b : a))
  const [ox, oy, ow, oh] = own
  const inside = (i: { cx: number; cy: number }) => i.cx >= ox && i.cx < ox + ow && i.cy >= oy && i.cy < oy + oh
  // A small piece cut off by the crop's side is the tip of a neighbour's effect.
  const fragment = (i: { px: number[]; side: boolean }) => i.side && i.px.length < minArea * 50
  for (const isl of islands) if (isl !== body && (isl.px.length < minArea || !inside(isl) || fragment(isl))) for (const i of isl.px) bg[i] = 1
}

/** The cell widened by `m` each side, kept inside `bounds`; and where the cell sits inside it. */
function withMargin([x, y, w, h]: Rect, m: number, [bx, , bw]: Rect): { outer: Rect; own: Rect } {
  const x0 = Math.max(bx, x - m)
  const x1 = Math.min(bx + bw, x + w + m)
  return { outer: [x0, y, x1 - x0, h], own: [x - x0, 0, w, h] }
}

function crop(sheet: PNG, [x0, y0, w, h]: Rect): PNG {
  const out = new PNG({ width: w, height: h })
  PNG.bitblt(sheet, out, x0, y0, w, h, 0, 0)
  return out
}

/**
 * Clears keyed pixels and strays, and places the crop on a canvas the cell's size plus the margin
 * each side, with the cell in the middle. Every expression of a character comes out the same size
 * and lined up, so swapping faces on stage never moves or rescales the body.
 */
/** Background mask of a sheet that is already transparent: pixels under `min` alpha. */
export function keyAlpha(png: PNG, min: number): Uint8Array {
  const bg = new Uint8Array(png.width * png.height)
  for (let i = 0; i < bg.length; i++) bg[i] = png.data[i * 4 + 3] < min ? 1 : 0
  return bg
}

function cutOut(cell: PNG, own: Rect, margin: number, tolerance: number, minArea: number, alphaMin?: number): PNG {
  const bg = alphaMin === undefined ? keyBackground(cell, tolerance) : keyAlpha(cell, alphaMin)
  const { width: w, height: h, data } = cell
  dropStrays(bg, w, h, own, minArea)
  for (let i = 0; i < w * h; i++) data[i * 4 + 3] = bg[i] ? 0 : alphaMin === undefined ? data[i * 4 + 3] : 255
  const out = new PNG({ width: own[2] + margin * 2, height: h })
  out.data.fill(0)
  PNG.bitblt(cell, out, 0, 0, w, h, margin - own[0], 0)
  return out
}

/** Nearest-neighbour enlargement by a whole number. */
export function enlarge(img: PNG, k: number): PNG {
  if (!Number.isInteger(k) || k < 1) throw new Error(`upscale must be a whole number ≥ 1, got ${k}`)
  if (k === 1) return img
  const out = new PNG({ width: img.width * k, height: img.height * k })
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const s = (((y / k) | 0) * img.width + ((x / k) | 0)) * 4
      const d = (y * out.width + x) * 4
      out.data[d] = img.data[s]; out.data[d + 1] = img.data[s + 1]
      out.data[d + 2] = img.data[s + 2]; out.data[d + 3] = img.data[s + 3]
    }
  }
  return out
}

function main(): void {
  const char = process.argv[2]
  if (!char || !/^[a-z-]+$/.test(char)) throw new Error('usage: npm run slice -- <character>')
  const src = join(ROOT, 'art-src/storytelling')
  const layout = JSON.parse(readFileSync(join(src, `${char}.layout.json`), 'utf8')) as Layout
  const sheet = PNG.sync.read(readFileSync(join(src, `${char}.png`)))
  const dest = join(ROOT, 'src/assets/storytelling/characters', char)
  mkdirSync(dest, { recursive: true })
  const tmp = join(tmpdir(), `slice-${process.pid}.png`)
  for (const [name, rect] of Object.entries(layout.cells)) {
    const bounds = layout.bounds ?? [0, 0, sheet.width, sheet.height]
    const margin = layout.margin ?? 24
    const { outer, own } = withMargin(rect, margin, bounds)
    const cut = cutOut(crop(sheet, outer), own, margin, layout.tolerance ?? 34, layout.minArea ?? 12, layout.alphaMin)
    const img = enlarge(cut, layout.upscale ?? 1)
    writeFileSync(tmp, PNG.sync.write(img))
    execFileSync('cwebp', ['-quiet', '-lossless', '-exact', tmp, '-o', join(dest, `${name}.webp`)])
    console.log(`${char}/${name}.webp  ${img.width}×${img.height}`)
  }
  rmSync(tmp, { force: true })
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main()
