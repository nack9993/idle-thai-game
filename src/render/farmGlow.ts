import { type Sprite, spriteRuns } from '../art/pixels'

/** The soft glow that says "tap me" on the farm: how long one swell and fade takes, and its faintest strength. */
export const GLOW_CYCLE_SEC = 1.8
export const GLOW_MIN = 0.3

/** Strength (GLOW_MIN..1) of the glow at `clock`. */
export function readyGlow(clock: number): number {
  return GLOW_MIN + ((1 - GLOW_MIN) / 2) * (1 - Math.cos((clock / GLOW_CYCLE_SEC) * 2 * Math.PI))
}

/** Opacity of the halo's rings, from the one touching the art outwards. */
export const HALO_ALPHA = [0.85, 0.45, 0.18] as const

/** The art pixels around `s`, by how many steps they are from it: ring 0 touches it. Empty pixels inside count too. */
export function haloCells(s: Sprite): { x: number; y: number; ring: number }[] {
  const seen = new Set<string>()
  let edge: [number, number][] = []
  for (const r of spriteRuns(s)) {
    for (let x = r.x; x < r.x + r.len; x++) {
      seen.add(`${x},${r.y}`)
      edge.push([x, r.y])
    }
  }
  const cells: { x: number; y: number; ring: number }[] = []
  for (let ring = 0; ring < HALO_ALPHA.length; ring++) {
    const next: [number, number][] = []
    for (const [x, y] of edge) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (seen.has(`${nx},${ny}`)) continue
        seen.add(`${nx},${ny}`)
        next.push([nx, ny])
        cells.push({ x: nx, y: ny, ring })
      }
    }
    edge = next
  }
  return cells
}
