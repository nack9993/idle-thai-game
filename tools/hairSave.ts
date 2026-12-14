/**
 * Dev-server endpoint for the hair editor (hair-editor.html): POST /__hair-save with the
 * full map of hand-drawn heads, and it rewrites src/art/drawnHeads.ts. Serve only.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { PAL } from '../src/art/pixels'

const HAIRS = ['bowl', 'short', 'long', 'ponytail', 'cap']
const VIEWS = ['front', 'side', 'back']
const W = 24
const H = 18
const MAX_BODY = 64 * 1024

type Heads = Record<string, Record<string, string[]>>

/** Checks the shape strictly: known hairs and views, 18 rows of 24 palette keys or '.'. */
export function validHeads(x: unknown): x is Heads {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false
  return Object.entries(x).every(
    ([hair, views]) =>
      HAIRS.includes(hair) &&
      typeof views === 'object' &&
      views !== null &&
      Object.entries(views).every(
        ([view, rows]) =>
          VIEWS.includes(view) &&
          Array.isArray(rows) &&
          rows.length === H &&
          rows.every((r) => typeof r === 'string' && r.length === W && [...r].every((c) => c === '.' || c in PAL)),
      ),
  )
}

export function drawnHeadsSource(heads: Heads): string {
  const body = Object.entries(heads)
    .filter(([, views]) => Object.keys(views).length > 0)
    .map(([hair, views]) => {
      const vs = Object.entries(views)
        .map(([view, rows]) => `    ${view}: [\n${rows.map((r) => `      '${r}',`).join('\n')}\n    ],`)
        .join('\n')
      return `  ${hair}: {\n${vs}\n  },`
    })
    .join('\n')
  return `/**
 * Hand-drawn customer heads, written by the hair editor (hair-editor.html, dev server only).
 * Each head is 24×18 rows of PAL keys, the face left out (it is stamped per frame); side faces left.
 * A hairstyle or view that is missing here is built from HAIR_STYLES in characters.ts.
 */
import type { Hair, HeadView } from './characters'

export const DRAWN_HEADS: Partial<Record<Hair, Partial<Record<HeadView, readonly string[]>>>> = {${body ? `\n${body}\n` : ''}}
`
}

export function hairSave(): Plugin {
  return {
    name: 'hair-save',
    apply: 'serve',
    configureServer(server) {
      const file = resolve(server.config.root, 'src/art/drawnHeads.ts')
      server.middlewares.use('/__hair-save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end()
          return
        }
        let raw = ''
        req.on('data', (c: Buffer) => {
          raw += c
          if (raw.length > MAX_BODY) req.destroy()
        })
        req.on('end', () => {
          let heads: unknown
          try {
            heads = JSON.parse(raw)
          } catch {
            heads = null
          }
          if (!validHeads(heads)) {
            res.statusCode = 400
            res.end('invalid heads')
            return
          }
          writeFileSync(file, drawnHeadsSource(heads))
          res.end('ok')
        })
      })
    },
  }
}
