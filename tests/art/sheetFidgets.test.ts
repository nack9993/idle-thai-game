import { describe, expect, it } from 'vitest'
import type { Fidget } from '../../src/art/characters'
import { SHEET_CUSTOMERS, SHEET_IDS, type SheetId } from '../../src/art/sheetCustomers'
import { drawnFidgets, SHEET_FIDGETS, sheetFidgetFrame, sheetFidgetSec } from '../../src/art/sheetFidgets'
import { pickFidget } from '../../src/render/customerLook'

describe('sheet fidgets', () => {
  for (const id of Object.keys(SHEET_FIDGETS) as SheetId[]) {
    const ch = SHEET_CUSTOMERS[id]
    for (const fidget of drawnFidgets(id)) {
      const { art, timing } = SHEET_FIDGETS[id]![fidget]!

      it(`${id} ${fidget}: full cells of known keys, standing on the foot row`, () => {
        const keys = new Set(['.', ...Object.keys(art.palette)])
        expect(art.palette.k).toBeDefined()
        for (const rows of art.frames) {
          expect(rows).toHaveLength(ch.cell)
          for (const row of rows) {
            expect(row).toHaveLength(ch.cell)
            for (const c of row) expect(keys.has(c), `unknown key ${c}`).toBe(true)
          }
          let lowest = rows.length - 1
          while (lowest > 0 && /^\.+$/.test(rows[lowest])) lowest--
          // Only a hop leaves the ground.
          if (fidget === 'hop') expect(lowest).toBeLessThanOrEqual(ch.footRow)
          else expect(lowest).toBe(ch.footRow)
        }
      })

      it(`${id} ${fidget}: plays every frame`, () => {
        expect(new Set(timing.map(([f]) => f))).toEqual(new Set(art.frames.keys()))
      })
    }
  }

  it('every queuing customer has something to do', () => {
    for (const id of SHEET_IDS) expect(drawnFidgets(id).length, id).toBeGreaterThan(0)
  })

  it('steps through the stretch and holds the last frame past the end', () => {
    expect(sheetFidgetFrame('uniGirl', 'stretch', 0)!.key).toBe('uniGirl:stretch:0')
    expect(sheetFidgetFrame('uniGirl', 'stretch', 0.8)!.key).toBe('uniGirl:stretch:3')
    expect(sheetFidgetFrame('uniGirl', 'stretch', 99)!.key).toBe('uniGirl:stretch:0')
    expect(sheetFidgetSec('uniGirl', 'stretch')).toBeCloseTo(1.7)
  })

  it('has nothing for a fidget or character without frames', () => {
    expect(sheetFidgetFrame('uniGirl', 'tap', 0)).toBeNull()
    expect(sheetFidgetSec('momKid', 'hop')).toBeNull()
    expect(drawnFidgets('visitorGuide')).toEqual([])
  })

  it('a character with drawn fidgets only ever picks those, whatever the mood', () => {
    const drawn: readonly Fidget[] = ['stretch']
    for (let n = 0; n < 50; n++) {
      for (const mood of ['neutral', 'bored', 'angry'] as const) expect(pickFidget(7, n, mood, 'student', drawn)).toBe('stretch')
    }
  })
})
