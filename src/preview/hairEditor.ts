/** Dev-only hair editor (hair-editor.html): paint customer heads pixel by pixel, save into drawnHeads.ts. */
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource/jersey-10/400.css'
import './hairEditor.css'
import {
  ANIM_FPS,
  type Anim,
  CHAR_H,
  CHAR_W,
  CUSTOMER_OUTFITS,
  customerFrame,
  frameCount,
  type Hair,
  HAIRS,
  HEAD_H,
  HEAD_VIEWS,
  headRows,
  type HeadView,
  previewHead,
  type View,
} from '../art/characters'
import { hex, PAL, type PalKey, type Palette, spriteRuns } from '../art/pixels'

const CELL = 22
const PREVIEW_SCALE = 4

const HAIR_NAMES: Record<Hair, string> = { bowl: 'bowl', short: 'short', long: 'long', ponytail: 'ponytail', cap: 'cap' }
const VIEW_NAMES: Record<HeadView, string> = { front: 'หน้า', side: 'ข้าง', back: 'หลัง' }

/** The keys worth painting a head with. Hair keys follow each outfit's colours. */
const PALETTE: readonly [string, string][] = [
  ['k', 'เส้นขอบ'],
  ['h', 'ผม'],
  ['H', 'เงาผม'],
  ['j', 'ไฮไลต์ผม'],
  ['s', 'ผิว'],
  ['S', 'เงาผิว'],
  ['q', 'หมวก'],
  ['Q', 'เงาหมวก'],
  ['r', 'แดง'],
  ['R', 'แดงเข้ม'],
  ['y', 'เหลือง'],
  ['w', 'ขาว'],
  ['e', 'เทา'],
  ['.', 'ยางลบ'],
]

type Tool = 'pen' | 'fill' | 'pick'
const TOOL_NAMES: Record<Tool, string> = { pen: 'ดินสอ', fill: 'ถังเท', pick: 'ดูดสี' }

/** Where the face is stamped on each view; painting over it hides the eyes or mouth. */
const FACE_GUIDES: Record<HeadView, readonly [number, number, number, number][]> = {
  front: [[8, 9, 2, 3], [14, 9, 2, 3], [10, 13, 4, 2], [6, 12, 2, 1], [16, 12, 2, 1]],
  side: [[5, 9, 2, 3], [4, 13, 2, 2], [7, 12, 2, 1]],
  back: [],
}

type Rows = string[]
type Key = `${Hair}:${HeadView}`

const STORE = 'hair-editor:sel'
const saved = JSON.parse(sessionStorage.getItem(STORE) ?? '{}') as Partial<{ hair: Hair; view: HeadView; outfit: number }>
const sel = {
  hair: HAIRS.includes(saved.hair as Hair) ? (saved.hair as Hair) : HAIRS[0],
  view: HEAD_VIEWS.includes(saved.view as HeadView) ? (saved.view as HeadView) : HEAD_VIEWS[0],
  outfit: Math.min(CUSTOMER_OUTFITS.length - 1, Math.max(0, saved.outfit ?? 0)),
  tool: 'pen' as Tool,
  color: 'h',
  guide: true,
}
const remember = () => sessionStorage.setItem(STORE, JSON.stringify({ hair: sel.hair, view: sel.view, outfit: sel.outfit }))

const key = (h: Hair, v: HeadView): Key => `${h}:${v}`
/** What each head looks like now, what was last saved, and what HAIR_STYLES builds. */
const heads = new Map<Key, Rows>()
const savedHeads = new Map<Key, string>()
const builtHeads = new Map<Key, Rows>()
for (const h of HAIRS)
  for (const v of HEAD_VIEWS) {
    heads.set(key(h, v), headRows(h, v))
    savedHeads.set(key(h, v), headRows(h, v).join('\n'))
    builtHeads.set(key(h, v), headRows(h, v, true))
  }
const undo = new Map<Key, Rows[]>()
const redo = new Map<Key, Rows[]>()

const cur = (): Rows => heads.get(key(sel.hair, sel.view))!
const swap = (): Palette => CUSTOMER_OUTFITS[sel.outfit]
const colorOf = (k: string): string => hex(swap()[k] ?? PAL[k as PalKey])
const dirty = (): boolean => [...heads].some(([k, r]) => r.join('\n') !== savedHeads.get(k))

// ---------- DOM ----------

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const grid = $<HTMLCanvasElement>('grid')
grid.width = CHAR_W * CELL
grid.height = HEAD_H * CELL
const gctx = grid.getContext('2d')!
const status = $<HTMLSpanElement>('status')

function buttons<T extends string | number>(
  host: HTMLElement,
  items: readonly T[],
  label: (t: T) => string,
  active: () => T,
  pick: (t: T) => void,
  decorate?: (b: HTMLButtonElement, t: T) => void,
): () => void {
  const els = items.map((t) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = label(t)
    b.addEventListener('click', () => {
      pick(t)
      refresh()
    })
    decorate?.(b, t)
    host.append(b)
    return [t, b] as const
  })
  return () => els.forEach(([t, b]) => b.setAttribute('aria-pressed', String(t === active())))
}

const syncHairs = buttons($('hairs'), HAIRS, (h) => HAIR_NAMES[h], () => sel.hair, (h) => {
  sel.hair = h
  remember()
})
const syncViews = buttons($('views'), HEAD_VIEWS, (v) => VIEW_NAMES[v], () => sel.view, (v) => {
  sel.view = v
  remember()
})
const syncTools = buttons($('tools'), ['pen', 'fill', 'pick'] as Tool[], (t) => TOOL_NAMES[t], () => sel.tool, (t) => (sel.tool = t))
const syncOutfits = buttons(
  $('outfits'),
  CUSTOMER_OUTFITS.map((_, i) => i),
  (i) => String(i + 1),
  () => sel.outfit,
  (i) => {
    sel.outfit = i
    remember()
  },
  (b, i) => {
    b.style.setProperty('--sw', hex(CUSTOMER_OUTFITS[i].h ?? PAL.h))
    b.setAttribute('aria-label', `ชุดที่ ${i + 1}`)
  },
)

const swatches = PALETTE.map(([k, name]) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'swatch'
  b.innerHTML = `<i></i><span>${name}</span><kbd>${k === '.' ? '⌫' : k}</kbd>`
  b.addEventListener('click', () => {
    sel.color = k
    if (sel.tool === 'pick') sel.tool = 'pen'
    refresh()
  })
  $('palette').append(b)
  return [k, b] as const
})
function syncSwatches(): void {
  for (const [k, b] of swatches) {
    b.setAttribute('aria-pressed', String(k === sel.color))
    const i = b.querySelector('i')!
    i.style.background = k === '.' ? '' : colorOf(k)
    i.classList.toggle('none', k === '.')
  }
}

$<HTMLInputElement>('guide').addEventListener('change', (e) => {
  sel.guide = (e.target as HTMLInputElement).checked
  drawGrid()
})

// ---------- editing ----------

function setCur(rows: Rows): void {
  heads.set(key(sel.hair, sel.view), rows)
  previewHead(sel.hair, sel.view, rows)
}

function snapshot(): void {
  const k = key(sel.hair, sel.view)
  const stack = undo.get(k) ?? []
  stack.push([...cur()])
  if (stack.length > 200) stack.shift()
  undo.set(k, stack)
  redo.set(k, [])
}

function paint(x: number, y: number, c: string): boolean {
  const rows = cur()
  if (rows[y][x] === c) return false
  const next = [...rows]
  next[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1)
  setCur(next)
  return true
}

function flood(x: number, y: number, c: string): void {
  const g = cur().map((r) => [...r])
  const from = g[y][x]
  if (from === c) return
  const stack: [number, number][] = [[x, y]]
  while (stack.length) {
    const [px, py] = stack.pop()!
    if (g[py]?.[px] !== from) continue
    g[py][px] = c
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1])
  }
  setCur(g.map((r) => r.join('')))
}

function cellAt(e: PointerEvent): [number, number] | null {
  const r = grid.getBoundingClientRect()
  const x = Math.floor(((e.clientX - r.left) / r.width) * CHAR_W)
  const y = Math.floor(((e.clientY - r.top) / r.height) * HEAD_H)
  return x >= 0 && x < CHAR_W && y >= 0 && y < HEAD_H ? [x, y] : null
}

let stroke: string | null = null
grid.addEventListener('contextmenu', (e) => e.preventDefault())
grid.addEventListener('pointerdown', (e) => {
  const at = cellAt(e)
  if (!at) return
  const [x, y] = at
  if (e.altKey || sel.tool === 'pick') {
    sel.color = cur()[y][x]
    if (sel.tool === 'pick') sel.tool = 'pen'
    refresh()
    return
  }
  const c = e.button === 2 ? '.' : sel.color
  snapshot()
  if (sel.tool === 'fill') {
    flood(x, y, c)
    refresh()
    return
  }
  stroke = c
  grid.setPointerCapture(e.pointerId)
  paint(x, y, c)
  refresh()
})
grid.addEventListener('pointermove', (e) => {
  const at = cellAt(e)
  $('coords').textContent = at ? `x ${at[0]} · y ${at[1]}` : 'x – · y –'
  if (stroke === null || !at) return
  if (paint(at[0], at[1], stroke)) refresh()
})
const endStroke = () => (stroke = null)
grid.addEventListener('pointerup', endStroke)
grid.addEventListener('pointercancel', endStroke)

function step(from: Map<Key, Rows[]>, to: Map<Key, Rows[]>): void {
  const k = key(sel.hair, sel.view)
  const prev = from.get(k)?.pop()
  if (!prev) return
  to.set(k, [...(to.get(k) ?? []), [...cur()]])
  setCur(prev)
  refresh()
}
$('undo').addEventListener('click', () => step(undo, redo))
$('redo').addEventListener('click', () => step(redo, undo))
$('reset').addEventListener('click', () => {
  snapshot()
  setCur([...builtHeads.get(key(sel.hair, sel.view))!])
  refresh()
})
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
  e.preventDefault()
  if (e.shiftKey) step(redo, undo)
  else step(undo, redo)
})

// ---------- save ----------

$('save').addEventListener('click', async () => {
  // Only heads that differ from what HAIR_STYLES builds are written out.
  const out: Partial<Record<Hair, Partial<Record<HeadView, Rows>>>> = {}
  for (const h of HAIRS)
    for (const v of HEAD_VIEWS) {
      const rows = heads.get(key(h, v))!
      if (rows.join('\n') !== builtHeads.get(key(h, v))!.join('\n')) (out[h] ??= {})[v] = rows
    }
  status.textContent = 'กำลังบันทึก…'
  try {
    const res = await fetch('/__hair-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(out) })
    if (!res.ok) throw new Error(await res.text())
    for (const [k, r] of heads) savedHeads.set(k, r.join('\n'))
    status.textContent = 'บันทึกแล้ว: src/art/drawnHeads.ts'
  } catch (err) {
    status.textContent = `บันทึกไม่ได้: ${err instanceof Error ? err.message : String(err)}`
  }
  refresh()
})
addEventListener('beforeunload', (e) => {
  if (dirty()) e.preventDefault()
})

// ---------- drawing ----------

function drawGrid(): void {
  const rows = cur()
  gctx.clearRect(0, 0, grid.width, grid.height)
  for (let y = 0; y < HEAD_H; y++)
    for (let x = 0; x < CHAR_W; x++) {
      const k = rows[y][x]
      gctx.fillStyle = k === '.' ? ((x + y) % 2 ? '#efe2c8' : '#f6ecd6') : colorOf(k)
      gctx.fillRect(x * CELL, y * CELL, CELL, CELL)
    }
  gctx.strokeStyle = 'rgba(58,36,32,0.12)'
  gctx.lineWidth = 1
  for (let x = 0; x <= CHAR_W; x++) {
    gctx.beginPath()
    gctx.moveTo(x * CELL + 0.5, 0)
    gctx.lineTo(x * CELL + 0.5, grid.height)
    gctx.stroke()
  }
  for (let y = 0; y <= HEAD_H; y++) {
    gctx.beginPath()
    gctx.moveTo(0, y * CELL + 0.5)
    gctx.lineTo(grid.width, y * CELL + 0.5)
    gctx.stroke()
  }
  if (!sel.guide) return
  gctx.setLineDash([4, 3])
  gctx.strokeStyle = '#d9473b'
  gctx.lineWidth = 2
  for (const [x, y, w, h] of FACE_GUIDES[sel.view]) gctx.strokeRect(x * CELL + 1, y * CELL + 1, w * CELL - 2, h * CELL - 2)
  gctx.setLineDash([])
}

const PREVIEWS: readonly { view: View; anim: Anim; name: string }[] = [
  { view: 'front', anim: 'idle', name: 'หน้า' },
  { view: 'left', anim: 'walk', name: 'ซ้าย' },
  { view: 'back', anim: 'walk', name: 'หลัง' },
  { view: 'right', anim: 'walk', name: 'ขวา' },
]
const previewCtx = PREVIEWS.map(({ name }) => {
  const fig = document.createElement('figure')
  const c = document.createElement('canvas')
  c.width = CHAR_W * PREVIEW_SCALE
  c.height = CHAR_H * PREVIEW_SCALE
  c.setAttribute('aria-label', `ตัวอย่างมุม${name}`)
  const cap = document.createElement('figcaption')
  cap.textContent = name
  fig.append(c, cap)
  $('previews').append(fig)
  return c.getContext('2d')!
})

let clock = 0
let last = performance.now()
function tick(now: number): void {
  clock += (now - last) / 1000
  last = now
  PREVIEWS.forEach(({ view, anim }, i) => {
    const ctx = previewCtx[i]
    const n = frameCount(view, anim)
    const frame = Math.floor(clock * ANIM_FPS[anim]) % n
    const s = customerFrame({ view, anim, frame, mood: 'neutral', hair: sel.hair, gear: 'plain' })
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    for (const r of spriteRuns(s, swap())) {
      ctx.fillStyle = hex(r.color)
      ctx.fillRect(r.x * PREVIEW_SCALE, r.y * PREVIEW_SCALE, r.len * PREVIEW_SCALE, PREVIEW_SCALE)
    }
  })
  requestAnimationFrame(tick)
}

function refresh(): void {
  syncHairs()
  syncViews()
  syncTools()
  syncOutfits()
  syncSwatches()
  drawGrid()
  const d = dirty()
  $<HTMLButtonElement>('save').disabled = !d
  if (d && status.textContent?.startsWith('บันทึกแล้ว')) status.textContent = ''
  if (d && !status.textContent) status.textContent = 'ยังไม่ได้บันทึก'
  if (!d && status.textContent === 'ยังไม่ได้บันทึก') status.textContent = ''
}

refresh()
requestAnimationFrame(tick)
