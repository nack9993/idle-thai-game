/**
 * HUD kit: the top HUD's frames (cash and seat bars, location sign, home key, star badge, day pill),
 * drawn by AI on one magenta sheet at Gemini's full grid (one grid cell per art pixel).
 *
 *   npx tsx tools/hudKit.ts               art-src/hud/hud-kit.jpeg → src/assets/hud/*.png
 *
 * Pieces are cut by tools/kitSheet.ts and written as transparent PNGs; hud.css stretches them as
 * 9-slices (border-image), so the slice widths there must match the art written here.
 *
 * The sign loses its rail: the ropes run up off the top of the screen instead (hud.css tiles the
 * rope pieces written here), so it hangs from above rather than from a rail that ends in mid-air.
 *
 * The seat bar is rebuilt: the sheet's bar has ten cells painted in, but seat counts vary, so the
 * bar keeps its medallion and right end and its middle becomes one empty column of the well, and
 * the cells are drawn by CSS.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import { findPieces, type Pix, piece, readImage } from './kitSheet'

const ROOT = resolve(import.meta.dirname, '..')
const SRC = resolve(ROOT, 'art-src/hud/hud-kit.jpeg')
const OUT = resolve(ROOT, 'src/assets/hud')

/** Piece names, row by row, left to right; null pieces are not written. */
const ROWS = [
  ['cashBar', 'seatBarSheet', null],
  ['sign', 'homeKey', 'starBadge'],
  ['dayNight', 'dayNoon', 'dayDusk'],
] as const

/** Seat bar columns: medallion and the well's left edge, one plain well column, the right end. */
const SEAT_LEFT = 25
const SEAT_WELL_COL = 29
const SEAT_RIGHT = 108

/** Sign rows above this are the rail; the ropes' knots start here. */
const SIGN_TOP = 5
/** Rope columns (left rope, right rope) and the rows of plain rope taken as the repeating tile. */
const ROPE_COLS = [16, 60]
const ROPE_ROWS = [6, 9]

function region(p: Pix, x0: number, x1: number, y0: number, y1: number): Pix {
  const px: Pix['px'] = []
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.push(p.px[y * p.w + x])
  return { w: x1 - x0, h: y1 - y0, px }
}

function columns(p: Pix, xs: number[]): Pix {
  const px = Array.from({ length: p.h }, (_, y) => xs.map((x) => p.px[y * p.w + x])).flat()
  return { w: xs.length, h: p.h, px }
}

function write(name: string, p: Pix) {
  const png = new PNG({ width: p.w, height: p.h })
  p.px.forEach((c, i) => {
    if (c) png.data.set([c[0], c[1], c[2], 255], i * 4)
  })
  writeFileSync(resolve(OUT, `${name}.png`), PNG.sync.write(png))
  console.log(`${name}: ${p.w}×${p.h}`)
}

const img = readImage(SRC)
const rows = findPieces(img)
mkdirSync(OUT, { recursive: true })
ROWS.forEach((names, r) =>
  names.forEach((name, i) => {
    if (!name) return
    const box = rows[r]?.[i]
    if (!box) throw new Error(`missing piece ${name} (row ${r}, #${i})`)
    const p = piece(img, box, false, 1)
    if (name === 'sign') {
      write('sign', region(p, 0, p.w, SIGN_TOP, p.h))
      write('signRopeL', region(p, ROPE_COLS[0], ROPE_COLS[0] + 2, ROPE_ROWS[0], ROPE_ROWS[1]))
      write('signRopeR', region(p, ROPE_COLS[1], ROPE_COLS[1] + 2, ROPE_ROWS[0], ROPE_ROWS[1]))
      return
    }
    if (name !== 'seatBarSheet') return write(name, p)
    const xs = [
      ...Array.from({ length: SEAT_LEFT }, (_, x) => x),
      ...Array.from({ length: 4 }, () => SEAT_WELL_COL),
      ...Array.from({ length: p.w - SEAT_RIGHT }, (_, x) => SEAT_RIGHT + x),
    ]
    write('seatBar', columns(p, xs))
  }),
)
