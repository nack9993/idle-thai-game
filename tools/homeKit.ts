/**
 * Writes the title screen's pixel keys to src/assets/hud: the big "open shop" key and the small
 * peach corner key, each up and pressed. They are drawn here as character maps and stretched as
 * CSS 9-slices (see `.home-play` and `.home-gear` in src/ui/hud.css). Slices, in art pixels:
 * top 6, left and right 5, bottom 7 up and 4 pressed. Run: npx tsx tools/homeKit.ts
 */
import { writeFileSync } from 'node:fs'
import { PNG } from 'pngjs'

/** K ink outline, H top light, F face, S face shade, L lip, D lip shadow. */
const UP = [
  '...KKKKKKKKKKKK...',
  '.KKHHHHHHHHHHHHKK.',
  '.KHHFFFFFFFFFFHHK.',
  'KHFFFFFFFFFFFFFFHK',
  'KHFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KFFFFFFFFFFFFFFFSK',
  'KSFFFFFFFFFFFFFSSK',
  'KSSSSSSSSSSSSSSSSK',
  'KLLLLLLLLLLLLLLLLK',
  'KLLLLLLLLLLLLLLLLK',
  '.KDLLLLLLLLLLLLDK.',
  '.KKDDDDDDDDDDDDKK.',
  '...KKKKKKKKKKKK...',
]
/** Pressed: the face sinks onto its lip, so the bottom slice is 4 rows. */
const DOWN = [...UP.slice(0, 11), 'KSSSSSSSSSSSSSSSSK', '.KDLLLLLLLLLLLLDK.', '.KKDDDDDDDDDDDDKK.', '...KKKKKKKKKKKK...']

/** The ink matches the logo's outline; the faces are the HUD's brick and peach (hud.css). */
const KEYS = {
  playKey: { K: 0x3a2420, H: 0xffb98a, F: 0xe0673f, S: 0xc4532f, L: 0x9c3f26, D: 0x6e2716 },
  cornerKey: { K: 0x3a2420, H: 0xffe9c9, F: 0xf5c08a, S: 0xe3a86c, L: 0xc9864a, D: 0x8f5728 },
} as const

function write(path: string, rows: string[], pal: Record<string, number>): void {
  const png = new PNG({ width: rows[0].length, height: rows.length })
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const i = (y * png.width + x) * 4
      const rgb = pal[c]
      if (rgb === undefined) return
      png.data[i] = rgb >> 16
      png.data[i + 1] = (rgb >> 8) & 0xff
      png.data[i + 2] = rgb & 0xff
      png.data[i + 3] = 0xff
    }),
  )
  writeFileSync(path, PNG.sync.write(png))
}

for (const [name, pal] of Object.entries(KEYS)) {
  write(`src/assets/hud/${name}.png`, UP, pal)
  write(`src/assets/hud/${name}Down.png`, DOWN, pal)
}
