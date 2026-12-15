/**
 * Turns the farm source art in art-src/farm/ into char-map sprites (src/art/farmSprites.ts).
 *
 *   npx tsx tools/importFarmArt.ts
 *
 * The sources are AI "pixel art": a coarse pixel grid upscaled by a fractional factor, with JPEG
 * noise and soft edges, on magenta, a flat colour (grey or black) or transparent. Per image the tool:
 *   1. finds the grid: the cell size W/N whose cell borders carry the most colour change,
 *   2. samples each cell's centre (median colour), keys out the background and drops specks,
 *   3. splits the image into its frames (side by side, left to right),
 *   4. merges near colours greedily into one palette per image (darkest = ink `k`),
 *   5. scales the frames down to game size: each game pixel takes the colour covering most of it,
 *      the darkest colours counting extra so 1-pixel outlines survive,
 *   6. adds a dark outline where the art has none, and lines frames of one group up on a shared
 *      anchor (soil line, or body centre for walk frames) so swapping frames does not jump.
 * JPEGs are converted with macOS `sips` into a temp dir first.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { PNG } from 'pngjs'
import type { DishId, IngredientId, PlantId } from '../src/core/types'

type Rgb = [number, number, number]
/** A pixel image; null is transparent. */
interface Img {
  w: number
  h: number
  px: (Rgb | null)[]
}
/** An image indexed into a palette; -1 is transparent. */
interface Indexed {
  w: number
  h: number
  px: number[]
}

/** 'grey' keys out any flat background colour from the border inwards (grey or black). */
type Bg = 'alpha' | 'magenta' | 'grey'
type Anchor = 'soil' | 'centroid'

interface Job {
  src: string
  frames: number
  bg: Bg
  /** Game pixels per source grid cell. */
  scale: number
  /** Per-frame overrides of `scale`, left to right. */
  frameScale?: readonly (number | undefined)[]
  /** Line the frames up as one group (same w×h) on this anchor; otherwise each frame is cropped alone. */
  align?: Anchor
  /** Add a dark ink outline (the art has none). */
  outline?: boolean
  /** Recolour the magenta-tinted ground shadow to a dark shadow instead of keying it out. */
  shadow?: boolean
  /** Drop purplish cells on the edge (magenta blended into dark green edges). */
  fringe?: boolean
  /** Drop pinkish cells touching the background, repeatedly: light art (cream boards, spoked wheels) blended with the magenta. */
  pink?: boolean
  /** Extra vote for dark colours (luma < 60) in the downscale, so thin outlines survive; 1 when the art's outlines are thick already. */
  darkWeight?: number
  /** Weight of art against background in the downscale; above 1 keeps thin lines (antennae, legs). */
  thin?: number
  /** Connected bits smaller than this many cells are noise. */
  minSpeck?: number
  /** Key out only cells within this RGB distance of pure magenta, not every magenta-tinted one: art with pink of its own (neon). */
  keyDist?: number
  /** Force a cell size when the detector is fooled. */
  cell?: number
  /** Colour merge distance, when the default leaves too many colours. */
  merge?: number
  /** Keep only the first `use` frames (the rest of the row is unused art). */
  use?: number
  /** Use only one of `of` equal horizontal bands of the source (a sheet with several rows of frames). */
  rows?: { of: number; index: number }
}

const ROOT = resolve(import.meta.dirname, '..')
const SRC_DIR = resolve(ROOT, 'art-src/farm')
const OUT = resolve(ROOT, 'src/art/farmSprites.ts')

/** Game pixels per source cell for menu icons: about 24px across, twice the old hand-drawn 12px. */
const DISH_SCALE = 0.5
/** Default RGB distance under which two colours are merged into one palette entry. */
const MERGE_DIST = 22
/** Palette keys after `k` (ink). */
const KEYS = 'ABCDEFGHIJLMNOPQRSTUVWXYZabcdefghijlmnopqrstuvwxyz0123456789'
/** The game's ink (PAL.k), used for added outlines. */
const INK: Rgb = [0x3a, 0x24, 0x20]
const SHADOW: Rgb = [0x3d, 0x33, 0x2b]

/** crops-v2.png: one plant per row, 4 growth stages left to right, transparent background. */
const CROP_SHEET = ['chili', 'garlic', 'shallot', 'lime', 'lemongrass', 'cucumber', 'watermelon', 'banana', 'mango', 'coconut', 'coffee'] as const
/** Growth strip per plant: a crop-<name>.png of its own, a row of crops-v2.png, or (basil) the herb strip. */
const CROP_ART = {
  rice: 'rice', flour: 'flour', papaya: 'papaya', tea: 'tea', basil: 'herb',
  ...Object.fromEntries(CROP_SHEET.map((p) => [p, p])),
} as Record<PlantId, string>
const PLANTS = Object.keys(CROP_ART) as PlantId[]
const CROP_SOURCES = [...new Set(Object.values(CROP_ART))]
/** Walk frames per animal. Oysters have no walking art; their pen shows shrimp. */
const ANIMALS = { pork: 'pig', poultry: 'chicken', shrimp: 'shrimp', oyster: 'shrimp', crab: 'crab', duck: 'duck' } as const
/** The icon sheet ingredients-v2.jpeg: 4 rows of 7, reading order. */
const ICON_SHEET = [
  ['pork', 'poultry', 'shrimp', 'rice', 'flour', 'basil', 'watermelon'],
  ['thai-tea', 'tea', 'chili', 'garlic', 'shallot', 'lime', 'coconut'],
  ['mango', 'banana', 'pineapple', 'papaya', 'tomato', 'cucumber', 'mushroom'],
  ['fish-sauce', 'paste', 'oil', 'salt', 'crab', 'fish', 'lemongrass'],
  // ingredients-extra.jpeg: one row of its own.
  ['oyster', 'duck', 'coffee'],
] as const
type SheetCell = (typeof ICON_SHEET)[number][number]
/** Ingredients the sheet has no icon for yet use a stand-in cell. */
const ICON_CELL: Record<IngredientId, SheetCell> = {
  pork: 'pork', poultry: 'poultry', shrimp: 'shrimp', oyster: 'oyster', duck: 'duck', crab: 'crab',
  rice: 'rice', flour: 'flour', basil: 'basil', chili: 'chili', garlic: 'garlic', shallot: 'shallot', lime: 'lime',
  lemongrass: 'lemongrass', cucumber: 'cucumber', papaya: 'papaya', watermelon: 'watermelon', banana: 'banana',
  mango: 'mango', coconut: 'coconut', tea: 'tea', coffee: 'coffee',
}
const INGREDIENTS = Object.keys(ICON_CELL) as IngredientId[]
/** The menu sheet art-src/dishes/dishes.jpeg: one location per row (bottom of the map first), station slots left to right. */
const DISH_SHEET: readonly (readonly DishId[])[] = [
  ['moo-ping', 'som-tam', 'pad-thai', 'kuay-tiew', 'cha-thai'],
  ['luk-chin-ping', 'kai-tod', 'hoi-tod', 'roti', 'taengmo-pun'],
  ['khao-man-kai', 'khao-kha-moo', 'kaprao', 'tom-yum-kung', 'oliang'],
  ['khanom-jeeb', 'ped-yang', 'kuay-jap', 'khao-moo-daeng', 'bua-loy'],
  ['khao-soi', 'massaman', 'poo-pad-pong-karee', 'khao-niao-mamuang', 'cha-thai-pun'],
]

const DECOR_SHEET = [
  ['stool', 'table', 'plant', 'flag'],
  ['lightbox', 'neon', 'spiritHouse', 'fan'],
  ['parasol', 'parasolBig', 'stringLights', 'bunting'],
] as const
/** Smaller scales for the tall pieces (spirit house, parasols): the back row has room for about 39px above the road before it covers the dish slots. */
const DECOR_TALL: readonly (readonly (number | undefined)[] | undefined)[] = [undefined, [, , 0.52], [0.47, 0.47]]

const JOBS = {
  ...Object.fromEntries(
    ICON_SHEET.map((row, index) => [
      `icons-${index + 1}`,
      index === 4
        ? { src: 'ingredients-extra.jpeg', frames: row.length, bg: 'magenta', scale: 0.5, outline: true, merge: 34 }
        : { src: 'ingredients-v2.jpeg', rows: { of: 4, index }, frames: row.length, bg: 'magenta', scale: index === 3 ? 0.54 : 0.58, outline: true, merge: 34 },
    ]),
  ),
  // crop-flour is drawn on a finer grid (12px cells, the others 21.3px), so it scales down further.
  // crop-papaya is a JPEG on black, on a fine grid like flour; scaled so it is no taller than flour.
  ...Object.fromEntries(
    CROP_SOURCES.map((p) => [
      `crop-${p}`,
      p === 'papaya'
        ? { src: 'crop-papaya.jpeg', frames: 4, bg: 'grey', scale: 0.37, align: 'soil', outline: true, thin: 2.5 }
        : (CROP_SHEET as readonly string[]).includes(p)
          ? { src: 'crops-v2.png', rows: { of: CROP_SHEET.length, index: CROP_SHEET.indexOf(p as (typeof CROP_SHEET)[number]) }, frames: 4, bg: 'alpha', scale: p === 'cucumber' || p === 'watermelon' ? 0.4 : 0.45, align: 'soil', outline: true, cell: 4.25 }
          : { src: `crop-${p}.png`, frames: 4, bg: 'alpha', scale: p === 'flour' ? 0.4 : 0.5, align: 'soil', outline: true },
    ]),
  ),
  ...Object.fromEntries(
    DISH_SHEET.map((row, index) => [
      `dishes-${index + 1}`,
      { src: '../dishes/dishes.jpeg', rows: { of: DISH_SHEET.length, index }, frames: row.length, bg: 'magenta', scale: DISH_SCALE, outline: true, merge: 40 },
    ]),
  ),
  // Shop decor, a 4x3 sheet on a 5.84px grid; scaled up (table 30 wide) so the small pieces stay readable.
  // Row 2 holds the pink neon sign, so it keys out only near-pure magenta.
  ...Object.fromEntries(
    DECOR_SHEET.map((row, index) => [
      `decor-${index + 1}`,
      { src: '../decor/decor.jpeg', rows: { of: DECOR_SHEET.length, index }, frames: row.length, bg: 'magenta', scale: 0.6, frameScale: DECOR_TALL[index], darkWeight: 1, merge: 36, cell: 5.84, ...(index === 1 ? { keyDist: 110 } : { pink: true }) },
    ]),
  ),
  // The home alley cart, front view, on the same 112-wide grid as the scene's CART_W.
  'shop-soi': { src: '../shops/soi.jpeg', frames: 1, bg: 'magenta', scale: 1, merge: 30, pink: true, outline: true },
  'shop-talad-nat': { src: '../shops/talad-nat.jpeg', frames: 1, bg: 'magenta', scale: 1, merge: 30, pink: true, outline: true, cell: 16.2 },
  'shop-tuek-thaew': { src: '../shops/tuek-thaew.jpeg', frames: 1, bg: 'magenta', scale: 1, merge: 30, pink: true, outline: true, cell: 16.5 },
  'shop-yaowarat': { src: '../shops/yaowarat.jpeg', frames: 1, bg: 'magenta', scale: 1, merge: 30, pink: true, outline: true, cell: 16.21 },
  'shop-hang': { src: '../shops/hang.jpeg', frames: 1, bg: 'magenta', scale: 1, merge: 30, pink: true, outline: true, cell: 16.21 },
  // animal-pig-v2.jpeg: a row of 4 walk frames on magenta, in the duck/crab style; the first two are used.
  'animal-pig': { src: 'animal-pig-v2.jpeg', frames: 4, use: 2, bg: 'magenta', scale: 0.6, align: 'centroid', darkWeight: 2.6, merge: 34 },
  // animal-chicken-v2.jpeg: a row of 4 walk frames on magenta, same style and settings as the pig.
  'animal-chicken': { src: 'animal-chicken-v2.jpeg', frames: 4, use: 2, bg: 'magenta', scale: 0.4, align: 'centroid', darkWeight: 1.8 },
  // animals-duck-crab.jpeg: a row of 4 walk frames each, on magenta; the first two are used.
  'animal-duck': { src: 'animals-duck-crab.jpeg', rows: { of: 2, index: 0 }, frames: 4, use: 2, bg: 'magenta', scale: 0.36, align: 'centroid' },
  'animal-crab': { src: 'animals-duck-crab.jpeg', rows: { of: 2, index: 1 }, frames: 4, use: 2, bg: 'magenta', scale: 0.4, align: 'centroid' },
  'animal-shrimp': { src: 'animal-shrimp.jpeg', frames: 2, bg: 'grey', scale: 0.28, align: 'centroid', outline: true, thin: 2.5 },
  tree: { src: 'tree.jpeg', frames: 2, bg: 'magenta', scale: 0.5, align: 'soil', fringe: true },
  barn: { src: 'barn.jpeg', frames: 1, bg: 'magenta', scale: 0.5, shadow: true },
  compost: { src: 'compost.jpeg', frames: 1, bg: 'magenta', scale: 0.5 },
  farmhand: { src: 'farmhand.jpeg', frames: 3, bg: 'magenta', scale: 0.6 },
  signs: { src: 'signs.jpeg', frames: 2, bg: 'magenta', scale: 0.6 },
  harvest: { src: 'harvest-flour.png', frames: 6, bg: 'alpha', scale: 0.37, align: 'soil', outline: true, cell: 13 },
} satisfies Record<string, Job>

// ---------- loading ----------

function loadPng(file: string, tmp: string): PNG {
  let path = join(SRC_DIR, file)
  if (!file.endsWith('.png')) {
    const out = join(tmp, basename(file).replace(/\.\w+$/, '.png'))
    execFileSync('sips', ['-s', 'format', 'png', path, '--out', out], { stdio: 'ignore' })
    path = out
  }
  return PNG.sync.read(readFileSync(path))
}

// ---------- grid ----------

/** Colour change between each pixel and its left (cols) or upper (rows) neighbour, summed per line. */
function edgeEnergy(png: PNG): { cols: Float64Array; rows: Float64Array } {
  const { width: W, height: H, data } = png
  const cols = new Float64Array(W)
  const rows = new Float64Array(H)
  const diff = (i: number, j: number) =>
    Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]) + Math.abs(data[i + 3] - data[j + 3])
  for (let y = 1; y < H; y++) {
    for (let x = 1; x < W; x++) {
      const i = (y * W + x) * 4
      cols[x] += diff(i, i - 4)
      rows[y] += diff(i, i - W * 4)
    }
  }
  return { cols, rows }
}

/** Best offset for cell size p and how strongly the cell borders stand out (1 = no better than average). */
function gridScore(e: Float64Array, p: number): { score: number; offset: number } {
  let mean = 0
  for (const v of e) mean += v
  mean /= e.length
  let best = { score: 0, offset: 0 }
  for (let o = 0; o < p; o += 0.5) {
    let s = 0
    let n = 0
    for (let k = o; k < e.length - 0.5; k += p) {
      s += e[Math.round(k)]
      n++
    }
    if (n && s / n / mean > best.score) best = { score: s / n / mean, offset: o }
  }
  return best
}

/** The finest cell size W/N whose borders score close to the best one (coarser multiples score the same). */
function detectGrid(png: PNG, forced?: number): { cell: number; ox: number; oy: number } {
  const { cols, rows } = edgeEnergy(png)
  if (forced) return { cell: forced, ox: gridScore(cols, forced).offset, oy: gridScore(rows, forced).offset }
  const cands: { cell: number; score: number }[] = []
  for (let n = Math.ceil(png.width / 80); n <= png.width / 6; n++) {
    const cell = png.width / n
    cands.push({ cell, score: gridScore(cols, cell).score + gridScore(rows, cell).score })
  }
  const top = Math.max(...cands.map((c) => c.score))
  const cell = Math.min(...cands.filter((c) => c.score >= 0.8 * top).map((c) => c.cell))
  return { cell, ox: gridScore(cols, cell).offset, oy: gridScore(rows, cell).offset }
}

// ---------- sampling + background ----------

const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const luma = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]

/** Median colour of the middle of each cell; null when mostly transparent. */
function sample(png: PNG, cell: number, ox: number, oy: number): Img {
  const w = Math.floor((png.width - ox) / cell)
  const h = Math.floor((png.height - oy) / cell)
  const px: (Rgb | null)[] = []
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const x0 = Math.round(ox + (cx + 0.3) * cell)
      const x1 = Math.round(ox + (cx + 0.7) * cell)
      const y0 = Math.round(oy + (cy + 0.3) * cell)
      const y1 = Math.round(oy + (cy + 0.7) * cell)
      const r: number[] = []
      const g: number[] = []
      const b: number[] = []
      let clear = 0
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (y * png.width + x) * 4
          if (png.data[i + 3] < 128) clear++
          else r.push(png.data[i]), g.push(png.data[i + 1]), b.push(png.data[i + 2])
        }
      }
      px.push(r.length <= clear ? null : [median(r), median(g), median(b)])
    }
  }
  return { w, h, px }
}

const isMagentaTinted = (c: Rgb) => c[0] - c[1] > 50 && c[2] - c[1] > 50 && Math.abs(c[0] - c[2]) < 70

function keyBackground(img: Img, bg: Bg, shadow: boolean, fringe: boolean, pink = false, keyDist?: number): void {
  if (bg === 'magenta' && keyDist !== undefined) {
    img.px = img.px.map((c) => (c && dist(c, [255, 0, 255]) < keyDist ? null : c))
    return
  }
  if (bg === 'magenta') {
    img.px = img.px.map((c) => {
      if (!c || !isMagentaTinted(c)) return c
      const bright = c[0] > 200 && c[2] > 200
      return shadow && !bright ? SHADOW : null
    })
    if (pink) {
      // Blue as far above green as red is never in this art's palette (wood, cream, red, teal); it is magenta bleed.
      const isPink = (c: Rgb) => c[0] > c[1] + 20 && c[2] > c[1] + 20
      const clear = (x: number, y: number) => x < 0 || y < 0 || x >= img.w || y >= img.h || !img.px[y * img.w + x]
      for (let changed = true; changed; ) {
        changed = false
        const drop = img.px.map((c, i) => {
          const x = i % img.w
          const y = Math.floor(i / img.w)
          return !!c && isPink(c) && (clear(x - 1, y) || clear(x + 1, y) || clear(x, y - 1) || clear(x, y + 1))
        })
        img.px = img.px.map((c, i) => {
          if (!drop[i]) return c
          changed = true
          return null
        })
      }
    }
    if (!fringe) return
    // Dark green edge cells blended with the magenta come out purplish (blue above green). Off by
    // default: several sources use a plum-brown outline that this test would also catch.
    const isFringe = (c: Rgb) => c[2] > c[1] + 6 && c[0] > c[1] + 15 && luma(c) < 110
    const clear = (x: number, y: number) => x < 0 || y < 0 || x >= img.w || y >= img.h || !img.px[y * img.w + x]
    const drop = img.px.map((c, i) => {
      const x = i % img.w
      const y = Math.floor(i / img.w)
      return !!c && isFringe(c) && (clear(x - 1, y) || clear(x + 1, y) || clear(x, y - 1) || clear(x, y + 1))
    })
    img.px = img.px.map((c, i) => (drop[i] ? null : c))
    return
  }
  if (bg === 'grey') {
    // Flood from the border over cells close to the border colour; the art's own light colours are
    // enclosed by its outline, so they survive.
    const border: Rgb[] = []
    for (let x = 0; x < img.w; x++) border.push(img.px[x]!, img.px[(img.h - 1) * img.w + x]!)
    const ref: Rgb = [0, 1, 2].map((i) => median(border.map((c) => c[i]))) as Rgb
    const seen = new Uint8Array(img.w * img.h)
    const stack: number[] = []
    for (let x = 0; x < img.w; x++) stack.push(x, (img.h - 1) * img.w + x)
    for (let y = 0; y < img.h; y++) stack.push(y * img.w, y * img.w + img.w - 1)
    while (stack.length) {
      const i = stack.pop()!
      if (seen[i]) continue
      seen[i] = 1
      const c = img.px[i]
      if (c && dist(c, ref) > 30) continue
      img.px[i] = null
      const x = i % img.w
      if (x > 0) stack.push(i - 1)
      if (x < img.w - 1) stack.push(i + 1)
      if (i >= img.w) stack.push(i - img.w)
      if (i < img.w * (img.h - 1)) stack.push(i + img.w)
    }
    // Pockets the flood cannot reach (inside the shrimp's antenna curl) when they are the bare grey.
    img.px = img.px.map((c) => (c && dist(c, ref) < 12 ? null : c))
  }
}

/** Removes 8-connected bits smaller than `min` cells. */
function despeckle(img: Img, min: number): void {
  const seen = new Uint8Array(img.w * img.h)
  for (let start = 0; start < img.px.length; start++) {
    if (seen[start] || !img.px[start]) continue
    const comp: number[] = []
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()!
      comp.push(i)
      const x = i % img.w
      const y = Math.floor(i / img.w)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if (nx < 0 || ny < 0 || nx >= img.w || ny >= img.h) continue
          const j = ny * img.w + nx
          if (!seen[j] && img.px[j]) {
            seen[j] = 1
            stack.push(j)
          }
        }
      }
    }
    if (comp.length < min) for (const i of comp) img.px[i] = null
  }
}

// ---------- frames ----------

function crop<T extends Img | Indexed>(img: T, x0: number, y0: number, x1: number, y1: number): T {
  const px: (T['px'][number])[] = []
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.push(img.px[y * img.w + x])
  return { w: x1 - x0, h: y1 - y0, px } as T
}

/** Splits side-by-side frames at empty columns, merging the closest pieces until `n` remain. */
function splitFrames(img: Img, n: number): Img[] {
  const used = (x: number) => {
    for (let y = 0; y < img.h; y++) if (img.px[y * img.w + x]) return true
    return false
  }
  const runs: [number, number][] = []
  for (let x = 0; x < img.w; x++) {
    if (!used(x)) continue
    if (runs.length && runs[runs.length - 1][1] === x) runs[runs.length - 1][1] = x + 1
    else runs.push([x, x + 1])
  }
  while (runs.length > n) {
    let gap = 1
    for (let i = 2; i < runs.length; i++) if (runs[i][0] - runs[i - 1][1] < runs[gap][0] - runs[gap - 1][1]) gap = i
    runs[gap - 1][1] = runs[gap][1]
    runs.splice(gap, 1)
  }
  if (runs.length !== n) throw new Error(`found ${runs.length} frames, expected ${n}`)
  return runs.map(([x0, x1]) => {
    const part = crop(img, x0, 0, x1, img.h)
    let y0 = 0
    let y1 = part.h
    const rowUsed = (y: number) => part.px.slice(y * part.w, (y + 1) * part.w).some(Boolean)
    while (!rowUsed(y0)) y0++
    while (!rowUsed(y1 - 1)) y1--
    return crop(part, 0, y0, part.w, y1)
  })
}

// ---------- palette ----------

/** Greedy merge, most common colour first; returns the palette and every frame indexed into it. */
function quantize(frames: Img[], merge: number): { pal: Rgb[]; frames: Indexed[] } {
  const counts = new Map<string, { c: Rgb; n: number }>()
  for (const f of frames) {
    for (const c of f.px) {
      if (!c) continue
      const k = c.join()
      const e = counts.get(k)
      if (e) e.n++
      else counts.set(k, { c, n: 1 })
    }
  }
  const pal: Rgb[] = []
  const lookup = new Map<string, number>()
  for (const { c } of [...counts.values()].sort((a, b) => b.n - a.n)) {
    let best = -1
    for (let i = 0; i < pal.length; i++) if (dist(pal[i], c) <= merge && (best < 0 || dist(pal[i], c) < dist(pal[best], c))) best = i
    if (best < 0) {
      best = pal.length
      pal.push(c)
    }
    lookup.set(c.join(), best)
  }
  return { pal, frames: frames.map((f) => ({ w: f.w, h: f.h, px: f.px.map((c) => (c ? lookup.get(c.join())! : -1)) })) }
}

// ---------- scaling ----------

/** Each target pixel takes the palette entry covering most of it; the darkest entries count extra. */
function downscale(img: Indexed, pal: Rgb[], scale: number, thin = 1, darkWeight = 1.6): Indexed {
  const w = Math.max(1, Math.round(img.w * scale))
  const h = Math.max(1, Math.round(img.h * scale))
  const sx = img.w / w
  const sy = img.h / h
  const weight = pal.map((c) => (luma(c) < 60 ? darkWeight : 1))
  const px: number[] = []
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const votes = new Map<number, number>()
      const y0 = ty * sy
      const y1 = y0 + sy
      const x0 = tx * sx
      const x1 = x0 + sx
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
        const fy = Math.min(y + 1, y1) - Math.max(y, y0)
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
          const fx = Math.min(x + 1, x1) - Math.max(x, x0)
          const i = img.px[y * img.w + x]
          votes.set(i, (votes.get(i) ?? 0) + fx * fy * (i < 0 ? 1 : weight[i] * thin))
        }
      }
      let best = -1
      let bestV = -1
      for (const [i, v] of votes) if (v > bestV || (v === bestV && i >= 0)) [best, bestV] = [i, v]
      px.push(best)
    }
  }
  return { w, h, px }
}

/** Drops lone pixels (no 4-neighbour), which an outline would blow up into blobs. */
function dropLonePixels(img: Indexed): Indexed {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= img.w || y >= img.h ? -1 : img.px[y * img.w + x])
  const px = img.px.map((c, i) => {
    const x = i % img.w
    const y = Math.floor(i / img.w)
    return c >= 0 && at(x - 1, y) < 0 && at(x + 1, y) < 0 && at(x, y - 1) < 0 && at(x, y + 1) < 0 ? -1 : c
  })
  return { w: img.w, h: img.h, px }
}

/** Grows the image by one pixel and inks every empty pixel that touches the art (4-neighbours). */
function addOutline(img: Indexed, ink: number): Indexed {
  const w = img.w + 2
  const h = img.h + 2
  const at = (x: number, y: number) => (x < 1 || y < 1 || x > img.w || y > img.h ? -1 : img.px[(y - 1) * img.w + x - 1])
  const px: number[] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = at(x, y)
      const touches = at(x - 1, y) >= 0 || at(x + 1, y) >= 0 || at(x, y - 1) >= 0 || at(x, y + 1) >= 0
      px.push(c >= 0 ? c : touches ? ink : -1)
    }
  }
  return { w, h, px }
}

function trim(img: Indexed): Indexed {
  let x0 = img.w
  let x1 = 0
  let y0 = img.h
  let y1 = 0
  img.px.forEach((c, i) => {
    if (c < 0) return
    const x = i % img.w
    const y = Math.floor(i / img.w)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x + 1)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y + 1)
  })
  return crop(img, x0, y0, x1, y1)
}

/** Horizontal anchor of a frame: middle of its soil (bottom rows) or its centre of mass. */
function anchorX(img: Indexed, anchor: Anchor): number {
  if (anchor === 'soil') {
    let lo = img.w
    let hi = 0
    for (let y = img.h - 2; y < img.h; y++) {
      for (let x = 0; x < img.w; x++) {
        if (img.px[y * img.w + x] < 0) continue
        lo = Math.min(lo, x)
        hi = Math.max(hi, x + 1)
      }
    }
    return Math.round((lo + hi) / 2)
  }
  let sum = 0
  let n = 0
  img.px.forEach((c, i) => {
    if (c >= 0) (sum += i % img.w), n++
  })
  return Math.round(sum / n)
}

/** Puts frames on one canvas size: bottoms on the same row, anchors on the same column. */
function alignGroup(frames: Indexed[], anchor: Anchor): Indexed[] {
  const ax = frames.map((f) => anchorX(f, anchor))
  const left = Math.max(...ax)
  const right = Math.max(...frames.map((f, i) => f.w - ax[i]))
  const h = Math.max(...frames.map((f) => f.h))
  return frames.map((f, i) => {
    const w = left + right
    const px = new Array<number>(w * h).fill(-1)
    const dx = left - ax[i]
    const dy = h - f.h
    f.px.forEach((c, j) => {
      px[(Math.floor(j / f.w) + dy) * w + (j % f.w) + dx] = c
    })
    return { w, h, px }
  })
}

/** Drops border rows and columns that are empty in every frame of a same-size group. */
function trimGroup(frames: Indexed[]): Indexed[] {
  const { w, h } = frames[0]
  const empty = (x0: number, y0: number, dx: number, dy: number, n: number) =>
    frames.every((f) => Array.from({ length: n }, (_, i) => f.px[(y0 + i * dy) * w + x0 + i * dx]).every((c) => c < 0))
  let l = 0
  let r = w
  let t = 0
  let b = h
  while (r - l > 1 && empty(l, 0, 0, 1, h)) l++
  while (r - l > 1 && empty(r - 1, 0, 0, 1, h)) r--
  while (b - t > 1 && empty(0, t, 1, 0, w)) t++
  while (b - t > 1 && empty(0, b - 1, 1, 0, w)) b--
  if (l === 0 && t === 0 && r === w && b === h) return frames
  return frames.map((f) => ({ w: r - l, h: b - t, px: Array.from({ length: (r - l) * (b - t) }, (_, i) => f.px[(t + Math.floor(i / (r - l))) * w + l + (i % (r - l))]) }))
}

// ---------- jobs ----------

interface Result {
  pal: Rgb[]
  /** Palette key per entry; `k` is the ink. */
  keys: string[]
  frames: Indexed[]
  grid: number
}

/** The `index`-th of `of` equal horizontal bands of `png`. */
function band(png: PNG, of: number, index: number): PNG {
  const h = Math.floor(png.height / of)
  const out = new PNG({ width: png.width, height: h })
  png.data.copy(out.data, 0, index * h * png.width * 4, (index + 1) * h * png.width * 4)
  return out
}

function run(job: Job, tmp: string): Result {
  const src = loadPng(job.src, tmp)
  const png = job.rows ? band(src, job.rows.of, job.rows.index) : src
  const { cell, ox, oy } = detectGrid(png, job.cell)
  const img = sample(png, cell, ox, oy)
  keyBackground(img, job.bg, job.shadow ?? false, job.fringe ?? false, job.pink, job.keyDist)
  despeckle(img, job.minSpeck ?? 4)
  const q = quantize(splitFrames(img, job.frames), job.merge ?? MERGE_DIST)
  let pal = q.pal
  let ink = pal.reduce((d, c, i) => (luma(c) < luma(pal[d]) ? i : d), 0)
  if (job.outline) {
    pal = [...pal, INK]
    ink = pal.length - 1
  }
  let frames = q.frames.map((f, i) => {
    const small = downscale(f, pal, job.frameScale?.[i] ?? job.scale, job.thin, job.darkWeight)
    return job.outline ? addOutline(trim(dropLonePixels(small)), ink) : trim(small)
  })
  if (job.use) frames = frames.slice(0, job.use)
  if (job.align) frames = trimGroup(alignGroup(frames, job.align))
  // Most merged colours vanish in the downscale; keep only the ones drawn.
  const used = [...new Set(frames.flatMap((f) => f.px.filter((c) => c >= 0)))].sort((a, b) => a - b)
  if (used.length - 1 > KEYS.length) throw new Error(`${job.src}: ${used.length} colours; raise its merge distance`)
  const remap = new Map(used.map((old, i) => [old, i]))
  frames = frames.map((f) => ({ ...f, px: f.px.map((c) => (c < 0 ? c : remap.get(c)!)) }))
  let n = 0
  const keys = used.map((old) => (old === ink ? 'k' : KEYS[n++]))
  return { pal: used.map((old) => pal[old]), keys, frames, grid: cell }
}

/** Empty tilled soil: the seed stage's mound without the seed (anything not soil-brown). */
function plotHole(seed: Indexed, pal: Rgb[]): Indexed {
  const soil = (c: Rgb) => c[0] > c[1] && c[1] >= c[2] - 4 && c[0] - c[2] > 25 && luma(c) < 130
  // Soil rows are the bottom rows whose run is wider than the seed.
  let top = seed.h - 1
  const width = (y: number) => seed.px.slice(y * seed.w, (y + 1) * seed.w).filter((c) => c >= 0).length
  while (top > 0 && width(top - 1) >= width(seed.h - 1) / 2) top--
  const px = seed.px.map((c, i) => {
    if (c < 0 || Math.floor(i / seed.w) < top) return -1
    return soil(pal[c]) ? c : nearestSoil(seed, i, pal, soil)
  })
  return trim({ w: seed.w, h: seed.h, px })
}

function nearestSoil(img: Indexed, i: number, pal: Rgb[], soil: (c: Rgb) => boolean): number {
  const x = i % img.w
  const y = Math.floor(i / img.w)
  for (let d = 1; d < img.w; d++) {
    for (const [nx, ny] of [[x - d, y], [x + d, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= img.w || ny >= img.h) continue
      const c = img.px[ny * img.w + nx]
      if (c >= 0 && soil(pal[c])) return c
    }
  }
  return img.px[i]
}

// ---------- output ----------

const hex = (c: Rgb) => '0x' + c.map((v) => v.toString(16).padStart(2, '0')).join('')

function rowsOf(img: Indexed, keys: string[]): string[] {
  return Array.from({ length: img.h }, (_, y) =>
    img.px
      .slice(y * img.w, (y + 1) * img.w)
      .map((c) => (c < 0 ? '.' : keys[c]))
      .join(''),
  )
}

function main(): void {
  const tmp = mkdtempSync(join(tmpdir(), 'farm-art-'))
  const out: string[] = [
    '/**',
    ' * Generated by tools/importFarmArt.ts from art-src/farm/. Do not edit by hand; re-run the tool.',
    ' * Each palette belongs to one source image; `k` is its ink.',
    ' */',
    `import type { AnimalId, DishId, IngredientId, PlantId } from '../core/types'`,
    `import type { Palette, Sprite } from './pixels'`,
    '',
  ]
  const results = new Map<string, Result>()
  try {
    for (const [name, job] of Object.entries(JOBS) as [string, Job][]) {
      const r = run(job, tmp)
      results.set(name, r)
      console.log(`${name}: grid ${r.grid.toFixed(3)}px, ${r.pal.length} colours, ${r.frames.map((f) => `${f.w}×${f.h}`).join(' ')}`)
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }

  // Palettes, pruned to the keys the sprites use.
  const palName = (name: string) => name.toUpperCase().replace(/^(CROP|ANIMAL)-/, '').replace(/-/g, '_') + '_PAL'
  const used = new Map<string, Set<number>>()
  const extra = new Map<string, Indexed[]>([['crop-rice', [plotHole(results.get('crop-rice')!.frames[0], results.get('crop-rice')!.pal)]]])
  for (const [name, r] of results) {
    const set = new Set<number>()
    for (const f of [...r.frames, ...(extra.get(name) ?? [])]) for (const c of f.px) if (c >= 0) set.add(c)
    used.set(name, set)
    out.push(`const ${palName(name)}: Palette = {`)
    r.pal.forEach((c, i) => {
      if (set.has(i)) out.push(`  ${r.keys[i]}: ${hex(c)},`)
    })
    out.push('}', '')
  }

  const sprite = (name: string, img: Indexed, indent: string): string[] => {
    const r = results.get(name)!
    return [`{`, `${indent}  w: ${img.w},`, `${indent}  h: ${img.h},`, `${indent}  pal: ${palName(name)},`, `${indent}  rows: [`, ...rowsOf(img, r.keys).map((row) => `${indent}    '${row}',`), `${indent}  ],`, `${indent}}`]
  }
  const one = (exp: string, name: string, frame: number, doc: string) => {
    const lines = sprite(name, results.get(name)!.frames[frame], '')
    out.push(`/** ${doc} */`, `export const ${exp}: Sprite = ${lines[0]}`, ...lines.slice(1), '')
  }
  const entry = (key: string, name: string, img: Indexed) => {
    const lines = sprite(name, img, '  ')
    out.push(`  ${key}: ${lines[0]}`, ...lines.slice(1, -1), `${lines[lines.length - 1]},`)
  }

  out.push('/** Pantry, recipe and product-bubble icons, in INGREDIENT_IDS order. */', 'export const INGREDIENT: Record<IngredientId, Sprite> = {')
  for (const id of INGREDIENTS) {
    const row = ICON_SHEET.findIndex((r) => (r as readonly string[]).includes(ICON_CELL[id]))
    const col = (ICON_SHEET[row] as readonly string[]).indexOf(ICON_CELL[id])
    entry(id, `icons-${row + 1}`, results.get(`icons-${row + 1}`)!.frames[col])
  }
  out.push('}', '')

  out.push('/** Menu icons, about 24px across: draw them at half the scale of other icons. */', 'export const DISH_ART: Record<DishId, Sprite> = {')
  DISH_SHEET.forEach((row, r) => row.forEach((id, col) => entry(id.includes('-') ? `'${id}'` : id, `dishes-${r + 1}`, results.get(`dishes-${r + 1}`)!.frames[col])))
  out.push('}', '')

  out.push('/** Seed, sprout, growing, ripe. All stages of a crop share w×h and the soil line. */', 'export const PLANT_STAGES: Record<PlantId, readonly Sprite[]> = {')
  for (const p of PLANTS) {
    out.push(`  ${p}: [`)
    for (const f of results.get(`crop-${CROP_ART[p]}`)!.frames) {
      const lines = sprite(`crop-${CROP_ART[p]}`, f, '    ')
      out.push(`    ${lines[0]}`, ...lines.slice(1, -1), `${lines[lines.length - 1]},`)
    }
    out.push('  ],')
  }
  out.push('}', '')

  for (const [exp, frame, doc] of [
    ['ANIMAL', 0, 'Side view, facing right; first walk frame.'],
    ['ANIMAL_STEP', 1, 'Second walk frame, same size as ANIMAL.'],
  ] as const) {
    out.push(`/** ${doc} */`, `export const ${exp}: Record<AnimalId, Sprite> = {`)
    for (const [id, src] of Object.entries(ANIMALS)) entry(id, `animal-${src}`, results.get(`animal-${src}`)!.frames[frame])
    out.push('}', '')
  }

  one('SHOP_SOI', 'shop-soi', 0, 'Home alley push cart, front view: a CART_W x CART_H body with a 1px outline around it.')
  one('SHOP_TALAD_NAT', 'shop-talad-nat', 0, 'Night market stall, front view: a CART_W x CART_H body with a 1px outline around it.')
  one('SHOP_TUEK_THAEW', 'shop-tuek-thaew', 0, 'Shophouse ground floor, front view: a CART_W x CART_H body with a 1px outline around it.')
  one('SHOP_YAOWARAT', 'shop-yaowarat', 0, 'Chinatown shopfront, front view: a CART_W wide body whose roof eaves overhang 6px each side, with a 1px outline around it.')
  one('SHOP_HANG', 'shop-hang', 0, 'Mall kiosk, front view: a CART_W wide body only 90px tall (the scene stretches its counter to CART_H), with a 1px outline around it.')
  out.push('/** Shop decor pieces; the two strips (stringLights, bunting) are one tile each, repeated by src/art/decor.ts. */', 'export const DECOR_ART = {')
  DECOR_SHEET.forEach((row, r) => row.forEach((id, col) => entry(id, `decor-${r + 1}`, results.get(`decor-${r + 1}`)!.frames[col])))
  out.push('} satisfies Record<string, Sprite>', '')
  one('TREE', 'tree', 0, 'Shade tree.')
  one('TREE_FRUIT', 'tree', 1, 'The same tree with ripe fruit; same size as TREE.')
  one('BARN', 'barn', 0, 'Barn on stilts (ยุ้งฉาง).')
  one('COMPOST', 'compost', 0, 'Compost box (กองปุ๋ย).')
  one('FARMHAND', 'farmhand', 0, 'Farmhand standing, facing right.')
  one('PRICE_SIGN', 'signs', 0, 'Plank board for prices.')
  one('HIRE_SIGN', 'signs', 1, 'Arrow sign: hiring.')
  out.push('/** Flour harvest: ripe wheat, scythe swing, stalks cut, sheaf lifts away (6 frames, one size). */', 'export const HARVEST_FLOUR: readonly Sprite[] = [')
  for (const f of results.get('harvest')!.frames) {
    const lines = sprite('harvest', f, '  ')
    out.push(`  ${lines[0]}`, ...lines.slice(1, -1), `${lines[lines.length - 1]},`)
  }
  out.push(']', '')
  const hole = sprite('crop-rice', extra.get('crop-rice')![0], '')
  out.push('/** Empty tilled soil: the seed-stage mound without the seed. */', `export const PLOT_HOLE: Sprite = ${hole[0]}`, ...hole.slice(1), '')

  writeFileSync(OUT, out.join('\n'))
  console.log(`-> ${OUT}`)
}

main()
