import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const DEBUG_PORT = 9448

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Starts the game's dev server and a throwaway headless Chrome, driven over the DevTools protocol. */
export async function openBrowser() {
  // envDir off: without .env.local the game has no Firebase, so made-up saves never reach the real cloud.
  const server = await createServer({ envDir: false, server: { port: 5199, hmr: false }, logLevel: 'error' })
  await server.listen()
  const url = server.resolvedUrls!.local[0]
  const profile = mkdtempSync(join(tmpdir(), 'rimtang-store-'))
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
  const exited = new Promise<void>((r) => chrome.once('exit', () => r()))

  let page: { webSocketDebuggerUrl: string } | undefined
  for (let i = 0; i < 40 && !page; i++) {
    await sleep(300)
    try {
      const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[]
      page = targets.find((t) => t.type === 'page')
    } catch { /* Chrome is still starting. */ }
  }
  if (!page) throw new Error('Chrome did not start; set CHROME to its path')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise<void>((r) => { ws.onopen = () => r() })

  let lastId = 0
  const waiting = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data))
    if (m.method === 'Network.requestWillBeSent' && !/^(http:\/\/localhost:|data:|blob:)/.test(m.params.request.url)) console.warn('outside request:', m.params.request.url)
    const p = waiting.get(m.id)
    waiting.delete(m.id)
    if (m.error) p?.reject(new Error(m.error.message))
    else p?.resolve(m.result)
  }
  const send = (method: string, params: object = {}): Promise<any> => new Promise((resolve, reject) => {
    waiting.set(++lastId, { resolve, reject })
    ws.send(JSON.stringify({ id: lastId, method, params }))
  })
  await send('Page.enable')
  // Second lock on the same door, in case the keys arrive some other way.
  await send('Network.enable')
  await send('Network.setBlockedURLs', { urls: ['*://*.googleapis.com/*', '*://*.firebaseapp.com/*'] })

  return {
    url,
    send,
    async run(expression: string) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async screenshot() {
      return Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')
    },
    /** Opens `path` with `save` loaded and the tutorial done. */
    async open(path: string, save: string, lang: string) {
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(location.pathname==='/'){localStorage.clear()
localStorage.setItem('sfi.save',${JSON.stringify(save)});localStorage.setItem('sfi.lang','${lang}')
localStorage.setItem('sfi.tutorial','99');localStorage.setItem('sfi.tutorial.move','1')}` })
      await send('Page.navigate', { url: new URL(path, url).href })
      await sleep(6000)
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier })
    },
    async close() {
      ws.close()
      chrome.kill()
      await exited
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
      await server.close()
    },
  }
}

/** Page code: leave the title screen, hide the dev buttons, then tap a HUD button by its `data-tut`. */
export const enterGame = (doc: string) => `(() => { const d=${doc}
const b=[...d.querySelectorAll('button')].find(b=>/^(เปิดร้าน|Open)/.test(b.textContent.trim()))
if(!b)throw new Error('title screen button not found');b.click()
const z=d.createElement('style');z.textContent='.dev,[class*=dev]{display:none!important}';d.head.append(z)})()`

export const tapHud = (doc: string, tut: string) => `(() => { const b=${doc}.querySelector('[data-tut="${tut}"]')
if(!b)throw new Error('HUD button not found: ${tut}');b.click()})()`
