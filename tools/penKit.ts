/**
 * Pen kits: the pieces the farm scene tiles into an animal pen (fence, floor, props), drawn by AI.
 *
 *   npx tsx tools/penKit.ts guide [out.png]   layout guide to send to Gemini with the kit prompt
 *   npx tsx tools/penKit.ts import            art-src/farm/pen-<animal>.* → src/art/penKit.ts
 *   npx tsx tools/penKit.ts preview [out.png] each kit composed into pens of in-game sizes
 *
 * The guide places every piece at its real art-pixel size as flat placeholder blocks on magenta.
 * Gemini keeps that layout, so the import needs no grid detection: it scales the returned image
 * back onto the guide's grid, samples each art pixel's centre, and keys out the magenta.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { PNG } from 'pngjs'

const ROOT = resolve(import.meta.dirname, '..')
const OUT = resolve(ROOT, 'src/art/penKit.ts')
/** Animals with a kit; the source is art-src/farm/pen-<animal>.jpeg or .png. */
const KITS = ['crab'] as const

const SCALE = 16
const GAP = 4
const BG = 0xff00ff

interface Piece {
  name: string
  w: number
  h: number
  /** Placeholder colour for each art pixel; null leaves the background. */
  paint: (x: number, y: number) => number | null
}

const INK = 0x3a2418
const WOOD = 0xa8743f
const WOOD_HI = 0xc99055
const WOOD_LO = 0x7a5030
const SAND = 0xe3c98f
const SAND_LO = 0xc9ae76
const WATER = 0x8fb8c8
const WATER_HI = 0xc4dde6
const ROCK = 0x9a948a
const ROCK_HI = 0xc2bdb2
const SHELL = 0xf0c8b8
const WEED = 0x5f8f3a

const inEllipse = (x: number, y: number, w: number, h: number, inset = 0) => {
  const dx = (x + 0.5 - w / 2) / (w / 2 - inset)
  const dy = (y + 0.5 - h / 2) / (h / 2 - inset)
  return dx * dx + dy * dy <= 1
}
/** An outlined blob: edge, fill, highlight in the top-left. */
const blob = (name: string, w: number, h: number, fill: number, hi: number, edge = INK): Piece => ({
  name,
  w,
  h,
  paint: (x, y) => {
    if (!inEllipse(x, y, w, h)) return null
    if (!inEllipse(x, y, w, h, 1)) return edge
    return x < w / 2 && y < h / 2 - 0.5 ? hi : fill
  },
})
const speckled = (name: string, base: number, speck: number, seed: number): Piece => ({
  name,
  w: 16,
  h: 16,
  paint: (x, y) => {
    let h = Math.imul(x * 374761393 + y * 668265263 + seed * 2246822519, 3266489917)
    h ^= h >>> 15
    return (h >>> 0) % 13 === 0 ? speck : base
  },
})
const railRows = [INK, WOOD_HI, WOOD_LO, INK]

/** The kit, row by row; the names become the fields of `PenKit`. */
const ROWS: Piece[][] = [
  [
    {
      name: 'post',
      w: 6,
      h: 6,
      paint: (x, y) => {
        if (x === 0 || y === 0 || x === 5 || y === 5) return INK
        if ((x === 2 || x === 3) && (y === 2 || y === 3)) return WOOD_LO // end-grain ring
        return y === 1 ? WOOD_HI : WOOD
      },
    },
    { name: 'railH', w: 16, h: 4, paint: (_x, y) => railRows[y] },
    { name: 'railV', w: 4, h: 16, paint: (x) => railRows[x] },
  ],
  [speckled('floor', SAND, SAND_LO, 1), speckled('floorAlt', SAND, WATER, 5)],
  [
    blob('poolBig', 20, 10, WATER, WATER_HI, SAND_LO),
    blob('poolSmall', 11, 6, WATER, WATER_HI, SAND_LO),
    blob('rock', 6, 5, ROCK, ROCK_HI),
    blob('pebble', 3, 3, ROCK, ROCK_HI),
    blob('shell', 4, 4, SHELL, 0xfff0e8),
    { name: 'weed', w: 6, h: 6, paint: (x, y) => ((x === 1 && y > 1) || (x === 3 && y > 0) || (x === 4 && y > 2) ? WEED : null) },
    { name: 'wood', w: 9, h: 3, paint: (x, y) => (x === 0 || x === 8 || y !== 1 ? INK : WOOD) },
  ],
]

interface Placed extends Piece {
  x: number
  y: number
}

/** Every piece with its top-left on the guide, and the guide's size, in art px. */
function layout(): { W: number; H: number; pieces: Placed[] } {
  const rowH = ROWS.map((r) => Math.max(...r.map((p) => p.h)))
  const rowW = ROWS.map((r) => r.reduce((s, p) => s + p.w, 0) + GAP * (r.length - 1))
  const pieces: Placed[] = []
  let y0 = GAP
  ROWS.forEach((row, i) => {
    let x0 = GAP
    for (const p of row) {
      pieces.push({ ...p, x: x0, y: y0 + Math.floor((rowH[i] - p.h) / 2) })
      x0 += p.w + GAP
    }
    y0 += rowH[i] + GAP
  })
  return { W: Math.max(...rowW) + 2 * GAP, H: y0, pieces }
}

function guide(out: string): void {
  const { W, H, pieces } = layout()
  const art: (number | null)[][] = Array.from({ length: H }, () => Array(W).fill(null))
  for (const p of pieces) for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) art[p.y + y][p.x + x] = p.paint(x, y)
  const png = new PNG({ width: W * SCALE, height: H * SCALE })
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const c = art[Math.floor(y / SCALE)][Math.floor(x / SCALE)] ?? BG
      const i = (y * png.width + x) * 4
      png.data[i] = c >> 16
      png.data[i + 1] = (c >> 8) & 0xff
      png.data[i + 2] = c & 0xff
      png.data[i + 3] = 255
    }
  }
  writeFileSync(out, PNG.sync.write(png))
  console.log(`${out}: ${W}×${H} art px at ${SCALE}× (${png.width}×${png.height})`)
}

// ---------- import ----------

type Rgb = [number, number, number]

function readImage(path: string): PNG {
  if (path.endsWith('.png')) return PNG.sync.read(readFileSync(path))
  const dir = mkdtempSync(join(tmpdir(), 'penkit-'))
  try {
    const png = join(dir, 'src.png')
    execFileSync('sips', ['-s', 'format', 'png', path, '--out', png], { stdio: 'ignore' })
    return PNG.sync.read(readFileSync(png))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const isMagenta = ([r, g, b]: Rgb) => r > 170 && b > 170 && g < 110
const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Per-channel median of the middle half of each art pixel's cell; null where it is magenta. */
function sample(img: PNG, W: number, H: number): (Rgb | null)[][] {
  const cw = img.width / W
  const ch = img.height / H
  return Array.from({ length: H }, (_, gy) =>
    Array.from({ length: W }, (_, gx) => {
      const rs: number[] = []
      const gs: number[] = []
      const bs: number[] = []
      let magenta = 0
      for (let y = Math.floor((gy + 0.25) * ch); y < Math.ceil((gy + 0.75) * ch); y++) {
        for (let x = Math.floor((gx + 0.25) * cw); x < Math.ceil((gx + 0.75) * cw); x++) {
          const i = (y * img.width + x) * 4
          const c: Rgb = [img.data[i], img.data[i + 1], img.data[i + 2]]
          if (isMagenta(c)) magenta++
          else rs.push(c[0]), gs.push(c[1]), bs.push(c[2])
        }
      }
      if (rs.length <= magenta) return null
      const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1]
      return [med(rs), med(gs), med(bs)] as Rgb
    }),
  )
}

/** Palette keys; `.` is transparent. */
const KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/** Merges near colours (growing the distance until they fit the keys) into one palette for the kit. */
function palette(colors: Rgb[]): { pal: Rgb[]; index: (c: Rgb) => number } {
  for (let d = 6; ; d += 2) {
    const pal: { c: Rgb; n: number }[] = []
    for (const c of colors) {
      const hit = pal.find((p) => dist(p.c, c) <= d)
      if (hit) hit.n++
      else pal.push({ c, n: 1 })
    }
    if (pal.length <= KEYS.length) {
      const cs = pal.map((p) => p.c)
      return { pal: cs, index: (c) => cs.reduce((best, p, i) => (dist(p, c) < dist(cs[best], c) ? i : best), 0) }
    }
  }
}

const hex = ([r, g, b]: Rgb) => `0x${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`

function importKits(): void {
  const { W, H, pieces } = layout()
  const names = pieces.map((p) => p.name)
  let out = `/* Generated by tools/penKit.ts from art-src/farm/pen-*. Do not edit. */\nimport type { Sprite } from './pixels'\n\n`
  out += `/** Pieces the farm scene tiles into a pen. */\nexport interface PenKit {\n${names.map((n) => `  ${n}: Sprite\n`).join('')}}\n\n`
  const entries: string[] = []
  for (const kit of KITS) {
    const src = ['jpeg', 'jpg', 'png'].map((e) => resolve(ROOT, `art-src/farm/pen-${kit}.${e}`)).find(existsSync)
    if (!src) throw new Error(`no source for pen kit ${kit}`)
    const img = readImage(src)
    const grid = sample(img, W, H)
    const colors = pieces.flatMap((p) => grid.slice(p.y, p.y + p.h).flatMap((row) => row.slice(p.x, p.x + p.w))).filter((c): c is Rgb => c !== null)
    const { pal, index } = palette(colors)
    const palName = `${kit.toUpperCase()}_PAL`
    out += `const ${palName} = { ${pal.map((c, i) => `${KEYS[i]}: ${hex(c)}`).join(', ')} }\n`
    const sprites = pieces.map((p) => {
      const rows = grid.slice(p.y, p.y + p.h).map((row) => row.slice(p.x, p.x + p.w).map((c) => (c ? KEYS[index(c)] : '.')).join(''))
      return `    ${p.name}: {\n      w: ${p.w},\n      h: ${p.h},\n      pal: ${palName},\n      rows: [\n${rows.map((r) => `        '${r}',\n`).join('')}      ],\n    },\n`
    })
    entries.push(`  ${kit}: {\n${sprites.join('')}  },\n`)
    console.log(`${kit}: ${img.width}×${img.height} → ${W}×${H} art px, ${pal.length} colours`)
  }
  out += `\n/** Pen kits by animal; pens without one keep the code-drawn floor and fence. */\nexport const PEN_KIT: Partial<Record<string, PenKit>> = {\n${entries.join('')}}\n`
  writeFileSync(OUT, out)
  console.log(`wrote ${OUT}`)
}

/** Pen sizes seen in game (art px): phone with 2 and 3 pens, tablet, desktop. */
const PREVIEW_SIZES = [
  [75, 48],
  [49, 48],
  [91, 33],
  [164, 38],
] as const

async function preview(out: string): Promise<void> {
  const { PEN_KIT } = await import('../src/art/penKit')
  const { penKitRuns, penLookOfKit } = await import('../src/render/penKitPaint')
  const S = 6
  const pad = 6
  const kits = Object.entries(PEN_KIT)
  const W = PREVIEW_SIZES.reduce((s, [w]) => s + w + pad, pad)
  const H = kits.length * (Math.max(...PREVIEW_SIZES.map(([, h]) => h)) + pad) + pad
  const art: number[][] = Array.from({ length: H }, () => Array(W).fill(0x6fae4a))
  kits.forEach(([, kit], k) => {
    let x0 = pad
    const y0 = pad + k * (Math.max(...PREVIEW_SIZES.map(([, h]) => h)) + pad)
    for (const [w, h] of PREVIEW_SIZES) {
      for (const r of penKitRuns(penLookOfKit(kit!), w, h, 7)) for (let i = 0; i < r.len; i++) art[y0 + r.y][x0 + r.x + i] = r.color
      x0 += w + pad
    }
  })
  const png = new PNG({ width: W * S, height: H * S })
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const c = art[Math.floor(y / S)][Math.floor(x / S)]
      const i = (y * png.width + x) * 4
      png.data.set([c >> 16, (c >> 8) & 0xff, c & 0xff, 255], i)
    }
  }
  writeFileSync(out, PNG.sync.write(png))
  console.log(`wrote ${out}`)
}

const [cmd, arg] = process.argv.slice(2)
if (cmd === 'guide') guide(arg ?? join(homedir(), 'Downloads', 'pen-kit-guide.png'))
else if (cmd === 'import') importKits()
else if (cmd === 'preview') void preview(arg ?? join(homedir(), 'Downloads', 'pen-kit-preview.png'))
else console.log('usage: npx tsx tools/penKit.ts guide [out.png] | import | preview [out.png]')
