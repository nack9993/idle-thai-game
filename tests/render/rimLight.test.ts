import { describe, expect, it } from 'vitest'
import { RIM_CHAR, rimOf } from '../../src/render/rimLight'

const head = { w: 5, h: 4, rows: ['.kkk.', 'khhhk', 'khssk', '.kkk.'] }

describe('rimOf', () => {
  it('lights the pixels just under the top outline', () => {
    expect(rimOf(head, 0, 1).rows).toEqual(['.....', `.${RIM_CHAR.repeat(3)}.`, '.....', '.....'])
  })

  it('goes depth pixels deep without crossing the far outline', () => {
    const r = rimOf(head, 0, 2).rows
    expect(r[1]).toBe(`.${RIM_CHAR.repeat(3)}.`)
    expect(r[2]).toBe(`.${RIM_CHAR.repeat(3)}.`)
    expect(r[3]).toBe('.....')
  })

  it('adds the inner edge on the lit side', () => {
    const r = rimOf(head, 1, 1).rows
    expect(r[1][3]).toBe(RIM_CHAR)
    expect(r[2][3]).toBe(RIM_CHAR)
    expect(r[2][1]).toBe('.')
  })

  it('never marks outline or empty pixels', () => {
    const r = rimOf(head, -1)
    r.rows.forEach((row, y) => [...row].forEach((c, x) => c === RIM_CHAR && expect('k.').not.toContain(head.rows[y][x])))
  })
})
