/** Pure motion curves for the cook/serve effects; the scene owns the sprites. */

export interface Point {
  x: number
  y: number
}

/** How long a tapped station squashes and springs back. */
export const SQUASH_SEC = 0.22
/** How long a served dish takes to fly from the tray to the customer. */
export const FLIGHT_SEC = 0.34
/** How high (art px) the dish arcs above the straight line. */
export const FLIGHT_LIFT = 16

/**
 * Station scale after a tap: squashes down, then overshoots tall and settles.
 * Area stays roughly constant, so it reads as a press, not a resize.
 */
export function squash(age: number): Point {
  if (age <= 0 || age >= SQUASH_SEC) return { x: 1, y: 1 }
  const p = age / SQUASH_SEC
  const k = Math.sin(p * Math.PI * 2) * (1 - p)
  return { x: 1 + 0.1 * k, y: 1 - 0.15 * k }
}

/** A point on a thrown arc from `from` to `to`, with `t` in 0..1 eased out so the dish lands softly. */
export function arcPoint(from: Point, to: Point, t: number, lift = FLIGHT_LIFT): Point {
  const c = Math.min(1, Math.max(0, t))
  const e = 1 - (1 - c) ** 2
  return {
    x: from.x + (to.x - from.x) * e,
    y: from.y + (to.y - from.y) * e - lift * 4 * e * (1 - e),
  }
}
