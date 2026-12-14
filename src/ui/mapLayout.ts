import { LOCATIONS } from '../core/data'

/** The location map is drawn in map units: 100 wide, 160 tall, one unit per art pixel. */
export const MAP_W = 100
export const MAP_H = 160
/** City blocks repeat every BLOCK units; streets run along the multiples. */
export const BLOCK = 20

export interface Pt {
  x: number
  y: number
}

/** Street corner each landmark stands on, bottom (first location) to top (last). */
const NODES: Record<string, Pt> = {
  soi: { x: 20, y: 146 },
  'talad-nat': { x: 60, y: 114 },
  'tuek-thaew': { x: 20, y: 86 },
  yaowarat: { x: 60, y: 56 },
  hang: { x: 20, y: 28 },
}

export function nodeAt(i: number): Pt {
  return NODES[LOCATIONS[i].id]
}

/** Centre line of the river at height `y`; it winds down the right edge. */
export function riverX(y: number): number {
  return 85 + 6 * Math.sin(y / 15)
}

/** Route from location i to i + 1: up a street, across at a cross street, up again. */
export function legPoints(i: number): Pt[] {
  const a = nodeAt(i)
  const b = nodeAt(i + 1)
  const cross = Math.round((a.y + b.y) / 2 / BLOCK) * BLOCK
  return [a, { x: a.x, y: cross }, { x: b.x, y: cross }, b]
}

/** Point a fraction `t` of the way along a street route, snapped to whole units. */
export function pointAlong(pts: readonly Pt[], t: number): Pt & { dir: 1 | -1 } {
  const first = pts[0]
  const last = pts[pts.length - 1]
  const dir = last.x >= first.x ? 1 : -1
  const lens = pts.slice(1).map((b, k) => Math.abs(b.x - pts[k].x) + Math.abs(b.y - pts[k].y))
  let d = Math.min(1, Math.max(0, t)) * lens.reduce((n, l) => n + l, 0)
  for (let k = 0; k < lens.length; k++) {
    if (d <= lens[k] || k === lens.length - 1) {
      const f = lens[k] === 0 ? 1 : Math.min(1, d / lens[k])
      const a = pts[k]
      const b = pts[k + 1]
      return { x: Math.round(a.x + (b.x - a.x) * f), y: Math.round(a.y + (b.y - a.y) * f), dir }
    }
    d -= lens[k]
  }
  return { ...last, dir }
}
