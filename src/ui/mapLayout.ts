import { MAP_ART_H } from '../art/mapArt'
import { LOCATIONS } from '../core/data'

/** The location map is laid out in map units: 100 across, as tall as the painted ground (9:16). */
export const MAP_W = 100
export const MAP_H = MAP_ART_H

export interface Pt {
  x: number
  y: number
}

/**
 * Where the truck parks at each location, on the dirt road beside its sign: bottom (first
 * location) to top (last). The truck stands with its wheels on this point.
 */
const NODES: Record<string, Pt> = {
  soi: { x: 37, y: 161 },
  'talad-nat': { x: 62, y: 149 },
  'tuek-thaew': { x: 39, y: 111 },
  yaowarat: { x: 62, y: 81 },
  hang: { x: 38, y: 46 },
}

/** Corners the road turns at between one location and the next (leg i runs from i to i + 1). */
const BENDS: readonly (readonly Pt[])[] = [
  [{ x: 62, y: 161 }],
  [{ x: 62, y: 111 }],
  [
    { x: 39, y: 89 },
    { x: 62, y: 89 },
  ],
  [{ x: 62, y: 46 }],
]

/** Centre of each location's name sign, under its landmark. */
const SIGNS: Record<string, Pt> = {
  soi: { x: 19, y: 169 },
  'talad-nat': { x: 62, y: 139 },
  'tuek-thaew': { x: 20, y: 104.5 },
  yaowarat: { x: 62, y: 71 },
  hang: { x: 21, y: 40.5 },
}

export function nodeAt(i: number): Pt {
  return NODES[LOCATIONS[i].id]
}

export function signAt(i: number): Pt {
  return SIGNS[LOCATIONS[i].id]
}

/** Road from location i to i + 1: straight runs along the dirt paths, turning at right angles. */
export function legPoints(i: number): Pt[] {
  return [nodeAt(i), ...BENDS[i], nodeAt(i + 1)]
}

/** Point a fraction `t` of the way along a road, snapped to tenths of a unit. */
export function pointAlong(pts: readonly Pt[], t: number): Pt & { dir: 1 | -1 } {
  const first = pts[0]
  const last = pts[pts.length - 1]
  const dir = last.x >= first.x ? 1 : -1
  const lens = pts.slice(1).map((b, k) => Math.abs(b.x - pts[k].x) + Math.abs(b.y - pts[k].y))
  const snap = (n: number) => Math.round(n * 10) / 10
  let d = Math.min(1, Math.max(0, t)) * lens.reduce((n, l) => n + l, 0)
  for (let k = 0; k < lens.length; k++) {
    if (d <= lens[k] || k === lens.length - 1) {
      const f = lens[k] === 0 ? 1 : Math.min(1, d / lens[k])
      const a = pts[k]
      const b = pts[k + 1]
      return { x: snap(a.x + (b.x - a.x) * f), y: snap(a.y + (b.y - a.y) * f), dir }
    }
    d -= lens[k]
  }
  return { ...last, dir }
}
