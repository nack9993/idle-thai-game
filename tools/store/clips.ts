/** Records site/img/{farm,night}.mp4 and their stills from the real game. See docs/store-assets.md. */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { enterGame, openBrowser, sleep, tapHud } from './browser'
import { seeds } from './seeds'

const FPS = 15
const SECONDS = 8
const out = process.argv[2] ?? 'site/img'
mkdirSync(out, { recursive: true })

/** Once held, game time moves only by __step, so a slow capture still plays back smoothly. */
const CLOCK = `{const p=performance.now.bind(performance),d=Date.now,raf=requestAnimationFrame.bind(window);let held=false,v=0,d0=0,v0=0,q=[],id=0,due=false
performance.now=()=>held?v:p();Date.now=()=>held?d0+(v-v0):d()
window.requestAnimationFrame=f=>{q.push([++id,f]);if(!held&&!due){due=true;raf(()=>{due=false;run(p())})}return id}
window.cancelAnimationFrame=i=>{q=q.filter(e=>e[0]!==i)}
const run=t=>{const z=q;q=[];for(const[,f]of z)f(t)}
window.__hold=()=>{v=v0=p();d0=d();held=true}
window.__step=ms=>{for(let k=0;k<4;k++){v+=ms/4;run(v)}return new Promise(r=>raf(()=>raf(()=>r(q.length))))}}`

const browser = await openBrowser()
const frames = mkdtempSync(join(tmpdir(), 'rimtang-clips-'))
try {
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 844, deviceScaleFactor: 1, mobile: false })
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK })
  for (const scene of ['farm', 'night'] as const) {
    await browser.open('/', seeds()[scene], 'th')
    await browser.run(enterGame('document'))
    await sleep(2500)
    if (scene === 'farm') await browser.run(tapHud('document', 'tab-farm'))
    await sleep(scene === 'night' ? 12_000 : 3000)
    await browser.run(`for(const e of document.querySelectorAll('body *'))if(!e.querySelector('canvas')&&e.tagName!=='CANVAS')e.style.setProperty('visibility','hidden','important')`)
    await browser.run('__hold()')
    const dir = join(frames, scene)
    mkdirSync(dir)
    for (let f = 0; f < FPS * SECONDS; f++) {
      await browser.run(`__step(${1000 / FPS})`)
      writeFileSync(join(dir, `${String(f).padStart(4, '0')}.png`), await browser.screenshot())
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, '%04d.png'),
      '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', '22',
      '-vf', 'scale=out_color_matrix=bt709,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-movflags', '+faststart', '-an', join(out, `${scene}.mp4`)])
    execFileSync('cwebp', ['-quiet', '-q', '82', join(dir, '0000.png'), '-o', join(out, `${scene}-still.webp`)])
    console.log(join(out, `${scene}.mp4`))
  }
} finally {
  await browser.close()
  rmSync(frames, { recursive: true, force: true })
}
process.exit(0)
