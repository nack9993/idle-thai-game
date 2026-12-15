/**
 * Night lamps of the backyard farm, in art pixels: festoon strings (ไฟระย้า) along the top and
 * bottom of the field between four poles, a bulb hung on each pen's top rail and a lantern
 * under the barn's eave. The scene bakes `lights` into the night lightmap and draws the bulbs.
 */
import type { Light } from './lightmap'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A sagging wire between two pole tops. */
export interface Wire {
  x0: number
  y0: number
  x1: number
  y1: number
  /** How far the middle hangs below the straight line, art px. */
  sag: number
}

export interface Pole {
  /** Left column of the 1px-wide pole. */
  x: number
  /** Top (where the wire ties on) and foot. */
  top: number
  foot: number
}

export interface Bulb {
  /** Top-left of the 2×2 bulb. */
  x: number
  y: number
  kind: 'festoon' | 'pen' | 'lantern'
}

export interface FarmLamps {
  poles: Pole[]
  wires: Wire[]
  bulbs: Bulb[]
  lights: Light[]
}

/** Bulbs on each festoon string. */
const FESTOON_BULBS = 5
const POLE_H = 10
const SAG = 4

/** Height of the wire at `x`: a parabola through both ends, `sag` deepest in the middle. */
export function wireY(w: Wire, x: number): number {
  const t = Math.min(1, Math.max(0, (x - w.x0) / (w.x1 - w.x0)))
  return w.y0 + (w.y1 - w.y0) * t + w.sag * 4 * t * (1 - t)
}

export function farmLamps(o: { field: Box; pens: readonly Box[]; barn: Box }): FarmLamps {
  const { field } = o
  const left = field.x - 2
  const right = field.x + field.w + 1
  const poles: Pole[] = []
  const wires: Wire[] = []
  const bulbs: Bulb[] = []
  const lights: Light[] = []
  const spacing = (right - left) / (FESTOON_BULBS + 1)

  // Top string just above the field, bottom string just below; each pool leans into the field.
  for (const [footY, lean] of [
    [field.y + 3, 1],
    [field.y + field.h + 3, -1],
  ] as const) {
    const top = footY - POLE_H
    poles.push({ x: left, top, foot: footY }, { x: right, top, foot: footY })
    const w: Wire = { x0: left, y0: top, x1: right, y1: top, sag: SAG }
    wires.push(w)
    for (let i = 1; i <= FESTOON_BULBS; i++) {
      const x = Math.round(left + i * spacing)
      const y = Math.round(wireY(w, x)) + 1
      bulbs.push({ x: x - 1, y, kind: 'festoon' })
      lights.push({ x, y: y + lean * field.h * 0.2, rx: spacing * 2.2, ry: field.h * 0.7, strength: 0.5 })
    }
  }

  for (const p of o.pens) {
    const x = Math.round(p.x + p.w / 2)
    bulbs.push({ x: x - 1, y: p.y + 3, kind: 'pen' })
    lights.push({ x, y: p.y + p.h * 0.45, rx: p.w * 0.75, ry: p.h * 0.75, strength: 0.9 })
  }

  const bx = Math.round(o.barn.x + o.barn.w / 2)
  bulbs.push({ x: bx - 1, y: Math.round(o.barn.y + o.barn.h * 0.45), kind: 'lantern' })
  lights.push({ x: bx, y: o.barn.y + o.barn.h * 0.75, rx: o.barn.w * 0.9, ry: o.barn.h * 0.8, strength: 0.9 })

  return { poles, wires, bulbs, lights }
}
