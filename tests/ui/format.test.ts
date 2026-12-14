import { describe, expect, it } from 'vitest'
import { D } from '../../src/core/decimal'
import { formatCash } from '../../src/ui/format'

describe('formatCash', () => {
  it.each([
    [0, '฿0'],
    [1234, '฿1,234'],
    [999_999, '฿999,999'],
    [12.7, '฿12'],
    [1.5e6, '฿1.50M'],
    [2e12, '฿2.00T'],
    [9.99e14, '฿999.00T'],
  ])('formats %s as %s', (n, out) => {
    expect(formatCash(D(n))).toBe(out)
  })

  it('switches to scientific notation past the suffixes', () => {
    expect(formatCash(D('1e300'))).toBe('฿1.00e300')
    expect(formatCash(D('1e15'))).toBe('฿1.00e15')
  })
})
