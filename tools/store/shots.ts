/** App Store screenshots from the real game. See docs/store-assets.md. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { enterGame, openBrowser, sleep, tapHud } from './browser'
import { seeds, type Scene } from './seeds'

/** CSS size x scale = the pixel size App Store Connect asks for. `band`/`font` size the headline. */
const DEVICES = {
  'iphone-6.3': { width: 402, height: 874, scale: 3, band: 145, font: 40 },
  'iphone-6.9': { width: 440, height: 956, scale: 3, band: 158, font: 44 },
  'ipad-13': { width: 1032, height: 1376, scale: 2, band: 190, font: 66 },
}

interface Shot { scene: Scene; bg: string; fg: string; th: string; en: string; taps?: string[]; settleMs: number }
const SHOTS: Shot[] = [
  { scene: 'soi', bg: '#ffbe2e', fg: '#2a1712', th: 'เปิดร้านสตรีทฟู้ด\nของตัวเอง', en: 'Run your own\nstreet food stall', settleMs: 9000 },
  { scene: 'farm', bg: '#2f6b3a', fg: '#fff0d8', th: 'ปลูกเอง เลี้ยงเอง\nส่งเข้าครัว', en: 'Grow it, raise it,\ncook it', taps: ['tab-farm'], settleMs: 2500 },
  { scene: 'night', bg: '#4b3450', fg: '#ffd65c', th: 'จ้างลูกน้อง\nแล้วร้านขายเองได้', en: 'Hire a crew and\nlet it run itself', settleMs: 9000 },
  { scene: 'map', bg: '#1d8577', fg: '#fff0d8', th: 'จากซอยหน้าบ้าน\nไปให้ถึงห้าง', en: 'From home alley\nto the mall', taps: ['move'], settleMs: 4000 },
  { scene: 'deco', bg: '#c2402a', fg: '#fff0d8', th: 'แต่งร้านให้สวย\nเรียกลูกค้า', en: 'Dress up the stall,\nbring in the crowd', taps: ['tab-manage', 'tab-upgrades'], settleMs: 2500 },
  { scene: 'mall', bg: '#fff0d8', fg: '#8f2a1a', th: '25 เมนูไทย\nใน 5 ทำเล', en: '25 Thai dishes\nin 5 places', settleMs: 9000 },
]

const out = process.argv[2] ?? join(homedir(), 'Documents', 'Rimtang App Store')
const only = process.argv[3]?.split(',')
const GAME = `document.querySelector('iframe').contentDocument`

const browser = await openBrowser()
try {
  for (const [device, d] of Object.entries(DEVICES)) {
    if (only && !only.includes(device)) continue
    await browser.send('Emulation.setDeviceMetricsOverride', { width: d.width, height: d.height, deviceScaleFactor: d.scale, mobile: true })
    for (const lang of ['th', 'en'] as const) {
      const dir = join(out, device, lang)
      mkdirSync(dir, { recursive: true })
      for (const [i, shot] of SHOTS.entries()) {
        const query = new URLSearchParams({ text: shot[lang], bg: shot.bg, fg: shot.fg, band: String(d.band), font: String(d.font) })
        await browser.open(`/tools/store/frame.html?${query}`, seeds()[shot.scene], lang)
        await browser.run(enterGame(GAME))
        await sleep(2500)
        for (const tut of shot.taps ?? []) {
          await browser.run(tapHud(GAME, tut))
          await sleep(300)
        }
        await sleep(shot.settleMs)
        const file = join(dir, `${i + 1}-${shot.scene}.png`)
        writeFileSync(file, await browser.screenshot())
        console.log(file)
      }
    }
  }
} finally {
  await browser.close()
}
process.exit(0)
