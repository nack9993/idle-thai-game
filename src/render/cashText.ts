import { Container, Graphics, Text } from 'pixi.js'

/**
 * Baht sign drawn on the pixel font's own grid. The number font has no ฿ glyph,
 * and iOS WebKit then renders the whole canvas string in a fallback font.
 */
const BAHT = ['..X..', 'XXXX.', 'X.X.X', 'X.X.X', 'XXXX.', 'X.X.X', 'X.X.X', 'XXXX.', '..X..']
const GLYPH_W = 5
const GLYPH_H = BAHT.length

export interface CashStyle {
  fontFamily: string
  fontSize: number
  fill: number
  stroke?: { color: number; width: number }
}

/** A centred label that may contain "฿", e.g. "฿1,200" or "+฿5". */
export class CashText extends Container {
  private readonly pre: Text
  private readonly num: Text
  private readonly glyph = new Graphics()
  private value = ''
  private style: CashStyle

  constructor(style: CashStyle) {
    super()
    this.style = style
    this.pre = new Text({ text: '', style: this.textStyle() })
    this.num = new Text({ text: '', style: this.textStyle() })
    this.pre.anchor.set(0, 0.5)
    this.num.anchor.set(0, 0.5)
    this.addChild(this.pre, this.glyph, this.num)
  }

  private textStyle() {
    const s = this.style
    return {
      fontFamily: s.fontFamily,
      fontSize: s.fontSize,
      fill: s.fill,
      ...(s.stroke ? { stroke: { ...s.stroke, join: 'miter' as const } } : {}),
    }
  }

  setStyle(patch: Partial<CashStyle>): void {
    const next = { ...this.style, ...patch }
    if (JSON.stringify(next) === JSON.stringify(this.style)) return
    this.style = next
    this.pre.style = this.textStyle()
    this.num.style = this.textStyle()
    this.layout()
  }

  set text(value: string) {
    if (value === this.value) return
    this.value = value
    this.layout()
  }

  get text(): string {
    return this.value
  }

  private layout(): void {
    const i = this.value.indexOf('฿')
    const hasBaht = i >= 0
    this.pre.text = hasBaht ? this.value.slice(0, i) : ''
    this.num.text = hasBaht ? this.value.slice(i + 1) : this.value

    // Jersey 10 sits on a 10-unit grid: one glyph pixel is fontSize / 10.
    const u = Math.max(1, Math.round(this.style.fontSize / 10))
    const g = this.glyph.clear()
    if (hasBaht) {
      const sw = this.style.stroke ? Math.max(1, Math.round(this.style.stroke.width / 2)) : 0
      const cells: [number, number][] = []
      BAHT.forEach((row, y) => [...row].forEach((ch, x) => ch === 'X' && cells.push([x, y])))
      if (sw) for (const [x, y] of cells) g.rect(x * u - sw, y * u - sw, u + sw * 2, u + sw * 2).fill(this.style.stroke!.color)
      for (const [x, y] of cells) g.rect(x * u, y * u, u, u).fill(this.style.fill)
    }

    const gap = hasBaht ? u : 0
    const glyphW = hasBaht ? GLYPH_W * u : 0
    const total = this.pre.width + (this.pre.text ? gap : 0) + glyphW + gap + this.num.width
    let x = -total / 2
    this.pre.x = x
    x += this.pre.width + (this.pre.text ? gap : 0)
    // Centre the sign on the digits, which sit a little below the line box centre.
    g.position.set(Math.round(x), Math.round(-(GLYPH_H * u) / 2 + this.style.fontSize * 0.04))
    x += glyphW + gap
    this.num.x = x
  }
}
