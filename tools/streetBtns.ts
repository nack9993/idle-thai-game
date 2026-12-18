/**
 * Street buttons: the store's gift box, the mailbox and the customer album under the cash bar. Each AI sheet has the plain
 * drawing on the left and the same one glowing on the right, on flat magenta, 128 cells across.
 *
 *   npx tsx tools/streetBtns.ts     art-src/hud/{gift-box,mailbox,album}.jpeg → src/assets/hud/*.png
 *
 * Writes three PNGs each: `name` (plain), `nameLit` (the glowing one, cut to the plain one's outline) and
 * `nameGlow` (rays and sparkles behind it, un-mixed from the magenta into real transparency), which
 * reaches GLOW cells past the art on every side; hud.css must use the same margin.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'
import { dist, isMagenta, readImage, type Rgb } from './kitSheet'

const ROOT = resolve(import.meta.dirname, '..')
const GRID = 128
const GLOW = 13
/** Fainter glow than this is JPEG noise. */
const MIN_ALPHA = 0.08

function cutSheet(name: string, src: string) {
  const img = readImage(resolve(ROOT, 'art-src/hud', src))
  const size = img.width / GRID
  /** A cell's colour: the median of its middle half. */
  const cell = (cx: number, cy: number): Rgb => {
    const v: number[][] = [[], [], []]
    for (let y = size / 4; y < size * 0.75; y++) {
      for (let x = size / 4; x < size * 0.75; x++) {
        const i = ((cy * size + y) * img.width + cx * size + x) * 4
        for (let k = 0; k < 3; k++) v[k].push(img.data[i + k])
      }
    }
    return v.map((a) => a.sort((p, q) => p - q)[a.length >> 1]) as Rgb
  }
  const on = (x: number, y: number) => !isMagenta(cell(x, y))

  let [x0, x1, y0, y1] = [GRID, 0, GRID, 0]
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < 58; x++) {
      if (!on(x, y)) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x + 1)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y + 1)
    }
  }
  const body = (x: number, y: number) => x >= x0 && x < x1 && y >= y0 && y < y1 && on(x, y)

  // How far right the glowing copy sits: the offset where the two drawings differ least.
  let shift = 0
  let best = Infinity
  for (let d = 50; d < GRID - x1; d++) {
    let diff = 0
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (on(x, y)) diff += dist(cell(x, y), cell(x + d, y))
    if (diff < best) [best, shift] = [diff, d]
  }

  const write = (suffix: string, margin: number, at: (x: number, y: number) => number[] | null) => {
    const png = new PNG({ width: x1 - x0 + 2 * margin, height: y1 - y0 + 2 * margin })
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        const c = at(x0 - margin + x, y0 - margin + y)
        if (c) png.data.set(c.map(Math.round), (y * png.width + x) * 4)
      }
    }
    writeFileSync(resolve(ROOT, 'src/assets/hud', `${name}${suffix}.png`), PNG.sync.write(png))
    console.log(`${name}${suffix}.png ${png.width}×${png.height}`)
  }
  write('', 0, (x, y) => (body(x, y) ? [...cell(x, y), 255] : null))
  write('Lit', 0, (x, y) => (body(x, y) ? [...cell(x + shift, y), 255] : null))
  write('Glow', GLOW, (x, y) => {
    if (body(x, y) || x + shift >= GRID) return null
    const [r, g, b] = cell(x + shift, y)
    const a = Math.min(1, Math.max(g / 225, 1 - b / 255))
    if (a < MIN_ALPHA) return null
    const unmix = (c: number, back: number) => Math.max(0, Math.min(255, (c - (1 - a) * back) / a))
    return [unmix(r, 255), unmix(g, 0), unmix(b, 255), a * 255]
  })
}

cutSheet('mailbox', 'mailbox.jpeg')
cutSheet('giftBox', 'gift-box.jpeg')
cutSheet('album', 'album.jpeg')
