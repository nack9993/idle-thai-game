/**
 * Turns an assembled 4-direction walk sheet (from the nb3-pixel-character-craft pipeline) into a
 * sprite module the scene can draw like the code-drawn customers.
 *
 *   npx tsx tools/importSheet.ts <sheet.png> <id> [mergeDist]
 *   npx tsx tools/importSheet.ts pixel_chars/uni_girl/out/uni_girl_walk_lockhead.png uniGirl
 *
 * The sheet is 8 columns of square cells, rows S, E, N, W, on a transparent background. An optional 5th
 * row holds a standing pose per view in its first 4 cells (front, right, back, left). The cell size
 * comes from the sheet itself (width / 8), so 32px (chibi_32) and 48px (cozy_48) sheets both work.
 * AI sheets carry JPEG noise (hundreds of near-identical colours), so colours are merged greedily,
 * most common first, into one palette entry when within MERGE_DIST. The darkest common entry becomes the
 * ink outline `k`, which the rim light looks for. Written to src/art/sheets/<id>.ts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'

const FRAMES = 8
const VIEWS = ['front', 'right', 'back', 'left'] as const
/** RGB distance under which two colours count as the same one; the optional 3rd argument overrides it. */
const MERGE_DIST = 20
/** Palette keys for the non-outline colours; `.` is empty, `k` ink and `y` the rim light. */
const KEYS = 'ABCDEFGHIJLMNOPQRSTUVWXYZabcdefghijlmnopqrstuvwxz0123456789'

type Rgb = [number, number, number]

const ROOT = resolve(import.meta.dirname, '..')

function main(): void {
  const [src, id, mergeArg] = process.argv.slice(2)
  const mergeDist = mergeArg === undefined ? MERGE_DIST : Number(mergeArg)
  if (!src || !/^[a-z][A-Za-z0-9]*$/.test(id ?? '') || !(mergeDist > 0)) {
    console.error('usage: tsx tools/importSheet.ts <sheet.png> <camelCaseId> [mergeDist]')
    process.exit(1)
  }
  const png = PNG.sync.read(readFileSync(resolve(ROOT, src)))
  const CELL = png.width / FRAMES
  const rowsDown = png.height / CELL
  if (!Number.isInteger(CELL) || (rowsDown !== VIEWS.length && rowsDown !== VIEWS.length + 1)) {
    throw new Error(`expected ${FRAMES} square cells across and ${VIEWS.length} (or ${VIEWS.length + 1} with standing poses) down, got ${png.width}×${png.height}`)
  }
  const at = (x: number, y: number): Rgb | null => {
    const i = (y * png.width + x) * 4
    return png.data[i + 3] < 128 ? null : [png.data[i], png.data[i + 1], png.data[i + 2]]
  }

  // Count colours, then merge them most common first.
  const counts = new Map<string, { c: Rgb; n: number }>()
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const c = at(x, y)
      if (!c) continue
      const k = c.join(',')
      const e = counts.get(k)
      if (e) e.n++
      else counts.set(k, { c, n: 1 })
    }
  }
  const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const entries: { c: Rgb; n: number }[] = []
  const lookup = new Map<string, number>()
  for (const { c, n } of [...counts.values()].sort((a, b) => b.n - a.n)) {
    let best = -1
    for (let i = 0; i < entries.length; i++) if (dist(entries[i].c, c) <= mergeDist && (best < 0 || dist(entries[i].c, c) < dist(entries[best].c, c))) best = i
    if (best < 0) {
      best = entries.length
      entries.push({ c, n: 0 })
    }
    entries[best].n += n
    lookup.set(c.join(','), best)
  }
  const luma = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]
  // The outline is the darkest colour that is used a lot: a few stray near-black pixels must not win.
  const total = entries.reduce((t, e) => t + e.n, 0)
  const ink = entries.reduce((d, e, i) => (e.n >= total * 0.02 && luma(e.c) < luma(entries[d].c) ? i : d), 0)
  const others = entries.map((_, i) => i).filter((i) => i !== ink)
  if (others.length > KEYS.length) throw new Error(`${entries.length} colours; pass a mergeDist above ${mergeDist}`)
  const keyOf = new Map<number, string>([[ink, 'k']])
  others.forEach((i, n) => keyOf.set(i, KEYS[n]))
  const hex = (c: Rgb) => '0x' + c.map((v) => v.toString(16).padStart(2, '0')).join('')

  const cellRows = (col: number, row: number): string[] =>
    Array.from({ length: CELL }, (_, y) =>
      Array.from({ length: CELL }, (_, x) => {
        const c = at(col * CELL + x, row * CELL + y)
        return c ? keyOf.get(lookup.get(c.join(','))!)! : '.'
      }).join(''),
    )

  // The ground line: the lowest opaque row in any frame.
  let footRow = 0
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) if (at(x, y)) footRow = Math.max(footRow, y % CELL)

  // Standing pose per view: the frame whose feet are closest together.
  const footSpan = (rows: string[]): number => {
    let lo = CELL
    let hi = -1
    for (let y = footRow - 2; y <= footRow; y++) {
      for (let x = 0; x < CELL; x++) {
        if (rows[y][x] === '.') continue
        lo = Math.min(lo, x)
        hi = Math.max(hi, x)
      }
    }
    return hi < 0 ? CELL : hi - lo
  }

  const out: string[] = [
    `/** Generated by tools/importSheet.ts from ${src}. Do not edit by hand; re-run the tool. */`,
    `import type { Palette } from '../pixels'`,
    `import type { SheetCharacter } from '../sheetCustomers'`,
    ``,
    `const palette: Palette = {`,
    ...[...keyOf].map(([i, k]) => `  ${k}: ${hex(entries[i].c)},`),
    `}`,
    ``,
    `export const ${id}: SheetCharacter = {`,
    `  cell: ${CELL},`,
    `  footRow: ${footRow},`,
    `  palette,`,
    `  stand: {`,
  ]
  const walk: string[] = []
  VIEWS.forEach((view, row) => {
    const frames = Array.from({ length: FRAMES }, (_, col) => cellRows(col, row))
    const stand = frames.reduce((b, f, i) => (footSpan(f) < footSpan(frames[b]) ? i : b), 0)
    out.push(`    ${view}: ${stand},`)
    walk.push(`    ${view}: [`)
    for (const f of frames) walk.push(`      [`, ...f.map((r) => `        '${r}',`), `      ],`)
    walk.push(`    ],`)
  })
  out.push(`  },`, `  walk: {`, ...walk, `  },`)
  if (rowsDown > VIEWS.length) {
    out.push(`  idle: {`)
    VIEWS.forEach((view, col) => out.push(`    ${view}: [`, ...cellRows(col, VIEWS.length).map((r) => `      '${r}',`), `    ],`))
    out.push(`  },`)
  }
  out.push(`}`, ``)

  mkdirSync(resolve(ROOT, 'src/art/sheets'), { recursive: true })
  const dest = resolve(ROOT, `src/art/sheets/${id}.ts`)
  writeFileSync(dest, out.join('\n'))
  console.log(`${entries.length} colours, foot row ${footRow} -> ${dest}`)
}

main()
