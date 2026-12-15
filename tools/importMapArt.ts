/**
 * Turns the location map art in art-src/map into web assets (src/assets/map/*.webp) and their
 * placement (src/art/mapArt.ts).
 *
 *   npx tsx tools/importMapArt.ts
 *
 * Sources, all the same size (9:16) and drawn to line up with each other:
 *   ground.(png|jpeg)  the painted map with no landmarks, signs, locks, route or truck.
 *                      Falls back to reference.jpeg (the full mockup) until a clean ground exists.
 *   landmarks.png      the five landmarks on a transparent layer, at their places on the ground.
 *   truck.png          the truck on a transparent layer.
 * The tool finds each sprite as a blob of opaque pixels, merges blobs that belong to one landmark
 * (the night market's two stalls), crops it and records its box in map units (100 across).
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PNG } from 'pngjs'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = join(ROOT, 'art-src/map')
const ASSETS = join(ROOT, 'src/assets/map')
const OUT = join(ROOT, 'src/art/mapArt.ts')
/** Output width of the ground in pixels: a 360pt-wide phone at 3x. Sprites scale by the same factor. */
const GROUND_W = 1080
/** Landmark ids from the bottom of the map (first location) to the top, matching LOCATIONS. */
const LANDMARKS = ['soi', 'talad-nat', 'tuek-thaew', 'yaowarat', 'hang'] as const
/** Blobs this close (px) are one sprite. */
const JOIN = 40
/** Transparent margin kept around a crop (px). */
const PAD = 4

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

function readPng(path: string): PNG {
  return PNG.sync.read(readFileSync(path))
}

/** Bounding boxes of opaque blobs, small specks dropped. */
function blobs(img: PNG): Box[] {
  const { width: W, height: H, data } = img
  const solid = (i: number) => data[i * 4 + 3] >= 128
  const seen = new Uint8Array(W * H)
  const out: Box[] = []
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || !solid(s)) continue
    const box = { x0: W, y0: H, x1: 0, y1: 0 }
    let n = 0
    const stack = [s]
    seen[s] = 1
    while (stack.length) {
      const i = stack.pop()!
      const x = i % W
      const y = (i / W) | 0
      n++
      box.x0 = Math.min(box.x0, x)
      box.x1 = Math.max(box.x1, x)
      box.y0 = Math.min(box.y0, y)
      box.y1 = Math.max(box.y1, y)
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H || seen[j] || !solid(j)) continue
        seen[j] = 1
        stack.push(j)
      }
    }
    if (n > 500) out.push(box)
  }
  return out
}

/** Merges boxes that touch or sit within JOIN px of each other. */
function merge(boxes: Box[]): Box[] {
  const out = boxes.map((b) => ({ ...b }))
  for (let again = true; again; ) {
    again = false
    for (let a = 0; a < out.length && !again; a++) {
      for (let b = a + 1; b < out.length && !again; b++) {
        const A = out[a]
        const B = out[b]
        if (A.x0 - JOIN > B.x1 || B.x0 - JOIN > A.x1 || A.y0 - JOIN > B.y1 || B.y0 - JOIN > A.y1) continue
        out[a] = { x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1) }
        out.splice(b, 1)
        again = true
      }
    }
  }
  return out
}

function webp(src: string, dest: string, width: number, lossless: boolean): void {
  const args = lossless ? ['-lossless', '-exact'] : ['-q', '82']
  execFileSync('cwebp', [...args, '-resize', String(width), '0', src, '-o', dest], { stdio: 'ignore' })
}

function main(): void {
  mkdirSync(ASSETS, { recursive: true })
  const tmp = mkdtempSync(join(tmpdir(), 'map-'))
  try {
    const groundSrc = ['ground.png', 'ground.jpeg', 'ground.jpg', 'reference.jpeg'].map((f) => join(SRC, f)).find(existsSync)
    if (!groundSrc) throw new Error('art-src/map has no ground.png, ground.jpeg or reference.jpeg')
    const groundPng = join(tmp, 'ground.png')
    execFileSync('sips', ['-s', 'format', 'png', groundSrc, '--out', groundPng], { stdio: 'ignore' })
    const ground = readPng(groundPng)
    const W = ground.width
    const H = ground.height
    const scale = GROUND_W / W
    const unit = W / 100
    webp(groundPng, join(ASSETS, 'ground.webp'), GROUND_W, false)

    const crop = (img: PNG, b: Box, name: string) => {
      const x0 = Math.max(0, b.x0 - PAD)
      const y0 = Math.max(0, b.y0 - PAD)
      const w = Math.min(img.width, b.x1 + PAD + 1) - x0
      const h = Math.min(img.height, b.y1 + PAD + 1) - y0
      const out = new PNG({ width: w, height: h })
      PNG.bitblt(img, out, x0, y0, w, h, 0, 0)
      const file = join(tmp, `${name}.png`)
      writeFileSync(file, PNG.sync.write(out))
      webp(file, join(ASSETS, `${name}.webp`), Math.round(w * scale), true)
      const r = (n: number) => Math.round(n * 10) / 10
      return { x: r(x0 / unit), y: r(y0 / unit), w: r(w / unit), h: r(h / unit) }
    }

    const layer = readPng(join(SRC, 'landmarks.png'))
    if (layer.width !== W || layer.height !== H) throw new Error('landmarks.png is not the size of the ground')
    // Bottom of the map first: that is the first location.
    const lms = merge(blobs(layer)).sort((a, b) => b.y1 - a.y1)
    if (lms.length !== LANDMARKS.length) throw new Error(`found ${lms.length} landmarks, want ${LANDMARKS.length}`)
    const placed = LANDMARKS.map((id, i) => [id, crop(layer, lms[i], id)] as const)

    const truckLayer = readPng(join(SRC, 'truck.png'))
    const trucks = merge(blobs(truckLayer))
    if (trucks.length !== 1) throw new Error(`found ${trucks.length} trucks, want 1`)
    const truck = crop(truckLayer, trucks[0], 'truck')

    const box = (b: { x: number; y: number; w: number; h: number }) => `x: ${b.x}, y: ${b.y}, w: ${b.w}, h: ${b.h}`
    const ids = LANDMARKS.map((id) => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()))
    writeFileSync(
      OUT,
      [
        '// Generated by tools/importMapArt.ts from art-src/map. Do not edit by hand.',
        "import groundUrl from '../assets/map/ground.webp'",
        ...LANDMARKS.map((id, i) => `import ${ids[i]}Url from '../assets/map/${id}.webp'`),
        "import truckUrl from '../assets/map/truck.webp'",
        '',
        '/** A sprite and its box on the map, in map units (the map is 100 across). */',
        'export interface MapSprite {',
        '  url: string',
        '  x: number',
        '  y: number',
        '  w: number',
        '  h: number',
        '}',
        '',
        `/** Map height in map units; the ground is ${W}x${H}. */`,
        `export const MAP_ART_H = ${Math.round((H / unit) * 10) / 10}`,
        'export const GROUND_URL: string = groundUrl',
        '',
        '/** Each location\'s landmark, keyed by location id. */',
        'export const LANDMARK_ART: Record<string, MapSprite> = {',
        ...placed.map(([id, b], i) => `  ${id.includes('-') ? `'${id}'` : id}: { url: ${ids[i]}Url, ${box(b)} },`),
        '}',
        '',
        '/** The truck, facing right, where it stands in the art. */',
        `export const TRUCK_ART: MapSprite = { url: truckUrl, ${box(truck)} }`,
        '',
      ].join('\n'),
    )
    console.log(`ground ${groundSrc.split('/').pop()} ${W}x${H}; wrote ${LANDMARKS.length + 2} sprites and ${OUT}`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

main()
