import { describe, expect, it } from 'vitest'
import { VIEWS } from '../../src/art/characters'
import { SHEET_CUSTOMERS, SHEET_IDLE_FRAME, SHEET_IDS, SHEET_WALK_FPS, sheetFrameIndex, sheetSprite } from '../../src/art/sheetCustomers'
import { ARCHETYPE_SHEETS, archetypeLook } from '../../src/render/customerLook'
import { ARCHETYPES } from '../../src/core/customers'

describe('sheet customers', () => {
  for (const id of SHEET_IDS) {
    const ch = SHEET_CUSTOMERS[id]

    it(`${id}: every frame is a full cell of known palette keys`, () => {
      const keys = new Set(['.', ...Object.keys(ch.palette)])
      for (const view of VIEWS) {
        expect(ch.walk[view].length).toBeGreaterThan(0)
        for (const rows of ch.walk[view]) {
          expect(rows).toHaveLength(ch.cell)
          for (const row of rows) {
            expect(row).toHaveLength(ch.cell)
            for (const c of row) expect(keys.has(c), `unknown key ${c}`).toBe(true)
          }
        }
      }
    })

    it(`${id}: has an ink outline for the rim light`, () => {
      expect(ch.palette.k).toBeDefined()
      expect(ch.walk.front[0].some((r) => r.includes('k'))).toBe(true)
    })

    it(`${id}: nothing hangs below the foot row and every frame touches near it`, () => {
      for (const view of VIEWS) {
        for (const rows of ch.walk[view]) {
          for (let y = ch.footRow + 1; y < ch.cell; y++) expect(rows[y]).toMatch(/^\.+$/)
          let lowest = rows.length - 1
          while (lowest > 0 && /^\.+$/.test(rows[lowest])) lowest--
          expect(ch.footRow - lowest).toBeLessThanOrEqual(2)
        }
      }
    })

    it(`${id}: walks through the cycle and stands on its standing frame`, () => {
      for (const view of VIEWS) {
        const n = ch.walk[view].length
        expect(sheetFrameIndex(id, view, 'walk', 0)).toBe(0)
        expect(sheetFrameIndex(id, view, 'walk', 1 / SHEET_WALK_FPS)).toBe(1 % n)
        expect(sheetFrameIndex(id, view, 'walk', n / SHEET_WALK_FPS)).toBe(0)
        for (const anim of ['idle', 'wait', 'eat', 'tap'] as const) {
          expect(sheetFrameIndex(id, view, anim, 3.7)).toBe(ch.idle ? SHEET_IDLE_FRAME : ch.stand[view])
        }
        expect(ch.stand[view]).toBeLessThan(n)
      }
    })

    if (ch.idle) {
      const idle = ch.idle
      it(`${id}: the standing pose is a full cell standing on the foot row`, () => {
        const keys = new Set(['.', ...Object.keys(ch.palette)])
        for (const view of VIEWS) {
          const rows = idle[view]
          expect(rows).toHaveLength(ch.cell)
          for (const row of rows) {
            expect(row).toHaveLength(ch.cell)
            for (const c of row) expect(keys.has(c), `unknown key ${c}`).toBe(true)
          }
          let lowest = rows.length - 1
          while (lowest > 0 && /^\.+$/.test(rows[lowest])) lowest--
          expect(lowest).toBe(ch.footRow)
          expect(sheetSprite(id, view, SHEET_IDLE_FRAME).rows).toBe(rows)
        }
      })
    }

    it(`${id}: gives the same sprite object for the same frame`, () => {
      expect(sheetSprite(id, 'front', 2)).toBe(sheetSprite(id, 'front', 2))
    })
  }

  it('only archetypes with sheets show up as one, and those sometimes do', () => {
    for (const { id } of ARCHETYPES) {
      const sheets = Array.from({ length: 300 }, (_, i) => archetypeLook(id, i * 2654435761 >>> 0).sheet)
      if (ARCHETYPE_SHEETS[id]) {
        const n = sheets.filter((s) => s !== null).length
        expect(n).toBeGreaterThan(300 / ARCHETYPE_SHEETS[id]!.every / 2)
        expect(n).toBeLessThan(300 / ARCHETYPE_SHEETS[id]!.every * 2)
      } else expect(sheets.every((s) => s === null)).toBe(true)
    }
  })

  it('every sheet an archetype lists actually turns up', () => {
    for (const [archetype, set] of Object.entries(ARCHETYPE_SHEETS)) {
      const seen = new Set(Array.from({ length: 600 }, (_, i) => archetypeLook(archetype as never, i * 2654435761 >>> 0).sheet))
      for (const id of set!.ids) expect(seen.has(id), `${archetype} never shows ${id}`).toBe(true)
    }
  })
})
