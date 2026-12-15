/**
 * Turns a street tile sheet from Gemini (art-src/map/street-<id>.jpeg) into game-size tiles
 * (src/assets/street/<id>-*.png) that the location's backdrop repeats edge to edge.
 *
 *   npx tsx tools/importStreetArt.ts [id]   (default soi)
 *
 * The sheet holds four tiles on magenta, in a 2x2 grid: far sidewalk (top left), curb and grass
 * (top right), plain road (bottom left) and a lane-marking strip (bottom right). Per tile the tool
 * finds the AI pixel grid, takes each cell's median colour, then makes the tile wrap: the last
 * columns are dithered into the first ones so the repeat has no seam (the road wraps both ways).
 * The road's manhole is cut out into its own sprite so it is placed once, not every tile.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PNG } from 'pngjs'

type Rgba = [number, number, number, number]
interface Img {
  w: number
  h: number
  px: Rgba[]
}

const ROOT = resolve(import.meta.dirname, '..')
const id = process.argv[2] ?? 'soi'
const OUT_DIR = join(ROOT, 'src/assets/street')
/** Per sheet: which far-sidewalk columns repeat, where the near sidewalk comes from, a manhole or not. */
interface Sheet {
  /** Columns of the far-sidewalk tile that repeat cleanly (whole stalls); all of it when absent. */
  walkCols?: [number, number]
  /** 'walk': the far paving flipped; 'kerb': the curb tile's painted kerb flipped; 'road': the road's top rows. */
  near: 'walk' | 'kerb' | 'road'
  manhole: boolean
  /** 'paint': keep only the lane paint over the road; 'band': keep the whole strip (a tile border). */
  lane?: 'paint' | 'band'
}
const SHEETS: Record<string, Sheet> = {
  soi: { near: 'walk', manhole: true },
  'talad-nat': { walkCols: [29, 201], near: 'kerb', manhole: false },
  'tuek-thaew': { walkCols: [28, 201], near: 'walk', manhole: false },
  yaowarat: { walkCols: [1, 221], near: 'kerb', manhole: false },
  hang: { walkCols: [24, 197], near: 'road', manhole: false, lane: 'band' },
}

/** Source pixels per game pixel; the sheets draw on an 8px grid. */
const CELL = 4

function load(file: string): PNG {
  const tmp = mkdtempSync(join(tmpdir(), 'street-'))
  try {
    const out = join(tmp, 'sheet.png')
    execFileSync('sips', ['-s', 'format', 'png', file, '--out', out], { stdio: 'ignore' })
    return PNG.sync.read(readFileSync(out))
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

const isMagenta = (d: Buffer, i: number) => d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200

/** The four tile rectangles: the non-magenta boxes, largest first per quadrant. */
function findTiles(png: PNG): { x0: number; y0: number; x1: number; y1: number }[] {
  const { width: W, height: H, data } = png
  const quads = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]
  return quads.map(([qx, qy]) => {
    let x0 = W
    let y0 = H
    let x1 = 0
    let y1 = 0
    for (let y = (qy * H) / 2; y < ((qy + 1) * H) / 2; y++) {
      for (let x = (qx * W) / 2; x < ((qx + 1) * W) / 2; x++) {
        if (isMagenta(data, (y * W + x) * 4)) continue
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
    }
    // Step in past the magenta-blended border.
    return { x0: x0 + 3, y0: y0 + 3, x1: x1 - 2, y1: y1 - 2 }
  })
}

/** Best grid offset along one axis for the fixed cell size. */
function gridOffset(png: PNG, r: { x0: number; y0: number; x1: number; y1: number }, axis: 'x' | 'y'): number {
  const { width: W, data } = png
  const n = axis === 'x' ? r.x1 - r.x0 : r.y1 - r.y0
  const e = new Float64Array(n)
  for (let y = r.y0 + 1; y < r.y1; y++) {
    for (let x = r.x0 + 1; x < r.x1; x++) {
      const i = (y * W + x) * 4
      const j = axis === 'x' ? i - 4 : i - W * 4
      const d = Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2])
      e[axis === 'x' ? x - r.x0 : y - r.y0] += d
    }
  }
  let best = { s: -1, o: 0 }
  for (let o = 0; o < CELL; o++) {
    let s = 0
    for (let k = o; k < n; k += CELL) s += e[k]
    if (s > best.s) best = { s, o }
  }
  return best.o
}

const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]

function sample(png: PNG, r: { x0: number; y0: number; x1: number; y1: number }): Img {
  const ox = r.x0 + gridOffset(png, r, 'x')
  const oy = r.y0 + gridOffset(png, r, 'y')
  const w = Math.floor((r.x1 - ox) / CELL)
  const h = Math.floor((r.y1 - oy) / CELL)
  const px: Rgba[] = []
  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const c: number[][] = [[], [], []]
      for (let y = Math.round(oy + (cy + 0.25) * CELL); y <= Math.round(oy + (cy + 0.75) * CELL); y++) {
        for (let x = Math.round(ox + (cx + 0.25) * CELL); x <= Math.round(ox + (cx + 0.75) * CELL); x++) {
          const i = (y * png.width + x) * 4
          for (let k = 0; k < 3; k++) c[k].push(png.data[i + k])
        }
      }
      px.push([median(c[0]), median(c[1]), median(c[2]), 255])
    }
  }
  return { w, h, px }
}

const at = (img: Img, x: number, y: number) => img.px[y * img.w + x]

function crop(img: Img, x0: number, y0: number, w: number, h: number): Img {
  const px: Rgba[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.push([...at(img, x0 + x, y0 + y)] as Rgba)
  return { w, h, px }
}

/** Deterministic 0..1 noise per pixel, so reruns give the same tiles. */
function noise(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

/** Drops the last k columns, dithering them into the first k so the right edge runs into the left. */
function wrapX(img: Img, k: number): Img {
  const w = img.w - k
  const px: Rgba[] = []
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < w; x++) {
      const t = (x + 0.5) / k
      px.push(x < k && noise(x, y) > t ? at(img, w + x, y) : at(img, x, y))
    }
  }
  return { w, h: img.h, px }
}

function transpose(img: Img): Img {
  const px: Rgba[] = []
  for (let x = 0; x < img.w; x++) for (let y = 0; y < img.h; y++) px.push(at(img, x, y))
  return { w: img.h, h: img.w, px }
}

const wrapY = (img: Img, k: number) => transpose(wrapX(transpose(img), k))

function flipY(img: Img): Img {
  const px: Rgba[] = []
  for (let y = img.h - 1; y >= 0; y--) for (let x = 0; x < img.w; x++) px.push(at(img, x, y))
  return { w: img.w, h: img.h, px }
}

const luma = (c: Rgba) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]

/** Rows whose average brightness differs most from the image's: where the strip's paint sits. */
function brightRows(img: Img, share = 0.015): { top: number; bottom: number } {
  const rows = Array.from({ length: img.h }, (_, y) => {
    let s = 0
    for (let x = 0; x < img.w; x++) s += luma(at(img, x, y))
    return s / img.w
  })
  // A row is paint when a few of its pixels stand well above the asphalt: catches thin ticks too.
  const base = median(img.px.map(luma))
  const lit = rows
    .map((_, y) => {
      let n = 0
      for (let x = 0; x < img.w; x++) if (Math.abs(luma(at(img, x, y)) - base) > 40) n++
      return n > img.w * share ? y : -1
    })
    .filter((y) => y >= 0)
  return { top: Math.min(...lit), bottom: Math.max(...lit) }
}

/** The lane paint alone: cream pixels kept, the asphalt around them cleared. */
function lanePaint(img: Img, keepBand = false): Img {
  const { top, bottom } = brightRows(img, keepBand ? 0.3 : 0.015)
  const band = crop(img, 0, top, img.w, bottom - top + 1)
  if (keepBand) return band
  // The asphalt's brightness from the whole strip: inside the band the paint can be the majority.
  const road = median(img.px.map(luma))
  return { ...band, px: band.px.map((c) => (luma(c) > road + 30 ? c : [0, 0, 0, 0])) }
}

/** Darkest compact blob: the manhole. Returns its box, padded by one pixel. */
function darkBlob(img: Img): { x: number; y: number; w: number; h: number } {
  const L = img.px.map(luma)
  const cut = median([...L]) - 35
  let x0 = img.w
  let y0 = img.h
  let x1 = 0
  let y1 = 0
  // Densest window of dark pixels, then grow to the dark pixels around it.
  let best = { n: 0, x: 0, y: 0 }
  const S = 16
  for (let y = 0; y + S < img.h; y += 2) {
    for (let x = 0; x + S < img.w; x += 2) {
      let n = 0
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (L[(y + j) * img.w + x + i] < cut) n++
      if (n > best.n) best = { n, x, y }
    }
  }
  // Mean-shift onto the dark ring's centre, then take the dark pixels inside a flat ellipse round it,
  // so the cracks leaving the rim don't stretch the box.
  let cx = best.x + S / 2
  let cy = best.y + S / 2
  for (let k = 0; k < 6; k++) {
    let sx = 0
    let sy = 0
    let n = 0
    for (let y = Math.max(0, Math.round(cy - 18)); y < Math.min(img.h, cy + 18); y++) {
      for (let x = Math.max(0, Math.round(cx - 24)); x < Math.min(img.w, cx + 24); x++) {
        if (L[y * img.w + x] < cut) (sx += x), (sy += y), n++
      }
    }
    if (n) (cx = sx / n), (cy = sy / n)
  }
  for (let y = Math.max(0, Math.round(cy - 18)); y < Math.min(img.h, cy + 18); y++) {
    for (let x = Math.max(0, Math.round(cx - 24)); x < Math.min(img.w, cx + 24); x++) {
      if (L[y * img.w + x] >= cut || ((x - cx) / 22) ** 2 + ((y - cy) / 16) ** 2 > 1) continue
      x0 = Math.min(x0, x)
      y0 = Math.min(y0, y)
      x1 = Math.max(x1, x)
      y1 = Math.max(y1, y)
    }
  }
  return { x: x0 - 1, y: y0 - 1, w: x1 - x0 + 3, h: y1 - y0 + 3 }
}

/** Patches a box with the road from just left of it (or right, near the edge). */
function patch(img: Img, b: { x: number; y: number; w: number; h: number }): void {
  const dx = b.x - b.w - 2 >= 0 ? -(b.w + 2) : b.w + 2
  for (let y = b.y; y < b.y + b.h; y++) {
    for (let x = b.x; x < b.x + b.w; x++) img.px[y * img.w + x] = [...at(img, x + dx, y)] as Rgba
  }
}

/** Round sprite cut from a box: pixels outside the inscribed ellipse are cleared. */
function ellipseCut(img: Img, b: { x: number; y: number; w: number; h: number }): Img {
  const out = crop(img, b.x, b.y, b.w, b.h)
  const cx = (b.w - 1) / 2
  const cy = (b.h - 1) / 2
  out.px = out.px.map((c, i) => {
    const x = i % b.w
    const y = Math.floor(i / b.w)
    return ((x - cx) / (cx + 0.5)) ** 2 + ((y - cy) / (cy + 0.5)) ** 2 <= 1 ? c : [0, 0, 0, 0]
  })
  return out
}

/** The first row, from the top, much brighter than the one above it: the top of the curb. */
function curbTopRow(img: Img): number {
  const row = (y: number) => {
    let s = 0
    for (let x = 0; x < img.w; x++) s += luma(at(img, x, y))
    return s / img.w
  }
  for (let y = 1; y < img.h; y++) if (row(y) - row(y - 1) > 18) return y
  return 0
}

/** The last bright band of rows (the painted kerb) and the shadow line under it. */
function kerbRows(img: Img): { top: number; bottom: number } {
  const row = (y: number) => {
    let s = 0
    for (let x = 0; x < img.w; x++) s += luma(at(img, x, y))
    return s / img.w
  }
  const base = median(Array.from({ length: img.h }, (_, y) => row(y)))
  let bottom = img.h - 1
  while (bottom > 0 && row(bottom) < base + 25) bottom--
  let top = bottom
  while (top > 0 && row(top - 1) >= base + 25) top--
  return { top, bottom: Math.min(img.h - 1, bottom + 2) }
}

function save(name: string, img: Img): void {
  const png = new PNG({ width: img.w, height: img.h })
  img.px.forEach((c, i) => png.data.set(c, i * 4))
  writeFileSync(join(OUT_DIR, `${id}-${name}.png`), PNG.sync.write(png))
  console.log(`${id}-${name}.png ${img.w}x${img.h}`)
}

function main(): void {
  const sheet = load(join(ROOT, `art-src/map/street-${id}.jpeg`))
  const [walkR, curbR, roadR, laneR] = findTiles(sheet)
  mkdirSync(OUT_DIR, { recursive: true })

  // Far sidewalk: shopfronts and paving down to its curb.
  const cfg = SHEETS[id]
  if (!cfg) throw new Error(`no sheet settings for ${id}`)
  const walkFull = sample(sheet, walkR)
  const walk = cfg.walkCols
    ? wrapX(crop(walkFull, cfg.walkCols[0], 0, cfg.walkCols[1] - cfg.walkCols[0], walkFull.h), 2)
    : wrapX(walkFull, 8)
  save('walk', walk)

  // Curb and grass: from the top curb's upper edge down; the far asphalt above it is cut.
  const curbFull = sample(sheet, curbR)
  const curbTop = curbTopRow(curbFull)
  const curb = wrapX(crop(curbFull, 0, curbTop, curbFull.w, curbFull.h - curbTop), 8)
  save('curb', curb)

  // Near sidewalk, flipped so its edge faces the road.
  if (cfg.near === 'walk') save('near', flipY(crop(walk, 0, walk.h - 20, walk.w, 20)))
  else if (cfg.near === 'kerb') {
    const k = kerbRows(curb)
    save('near', flipY(crop(curb, 0, k.top, curb.w, k.bottom - k.top + 1)))
  }

  const road = sample(sheet, roadR)
  if (cfg.manhole) {
    const hole = darkBlob(road)
    save('manhole', ellipseCut(road, hole))
    patch(road, hole)
  }
  const roadTile = wrapY(wrapX(road, 10), 10)
  save('road', roadTile)
  if (cfg.near === 'road') save('near', crop(roadTile, 0, 0, roadTile.w, 20))

  save('lane', wrapX(lanePaint(sample(sheet, laneR), cfg.lane === 'band'), 6))
}

main()
