/**
 * Lays a pen kit out over a pen of any size: tiled floor, a seeded scatter of props, then the
 * fence (rails tiled along the edges, posts at the corners and spaced along the long sides).
 * Pure: returns colour runs in pen-local art pixels, clipped to the pen.
 */
import type { PenKit } from '../art/penKit'
import { type Run, type Sprite, spriteRuns } from '../art/pixels'
import { seededRandom } from './critters'

/**
 * Share of floor tiles that use the alternate tile. Off: the crab kit's damp tile is darker than its
 * dry one, so a mix reads as a checkerboard.
 */
const ALT_FLOOR = 0
/** Fence posts along the top and bottom sit about this far apart. */
const POST_SPACING = 22
/** Props keep this far from the pen edge (the fence is 4-6 px thick). */
const PROP_INSET = 5
/** Props stay out of this many top rows, where the pen's name and timer sit. */
const PROP_TOP = 8

type Box = { x: number; y: number; w: number; h: number }

export function penKitRuns(kit: PenKit, w: number, h: number, seed: number): Run[] {
  const runs: Run[] = []
  const put = (s: Sprite, x0: number, y0: number) => {
    for (const r of spriteRuns(s)) {
      const y = y0 + r.y
      if (y < 0 || y >= h) continue
      const a = Math.max(0, x0 + r.x)
      const b = Math.min(w, x0 + r.x + r.len)
      if (b > a) runs.push({ x: a, y, len: b - a, color: r.color })
    }
  }
  const rand = seededRandom(seed)

  // Floor.
  const T = kit.floor.w
  for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) put(rand() < ALT_FLOOR ? kit.floorAlt : kit.floor, x, y)

  // Props: biggest first, each at a free random spot; ones that find no room are skipped.
  const props = [kit.poolBig, kit.poolSmall, kit.rock, kit.weed, kit.weed, kit.shell, kit.wood, kit.pebble, kit.pebble]
  const taken: Box[] = []
  const free = (b: Box) => taken.every((t) => b.x + b.w + 1 <= t.x || t.x + t.w + 1 <= b.x || b.y + b.h + 1 <= t.y || t.y + t.h + 1 <= b.y)
  const budget = Math.max(2, Math.floor((w * h) / 400))
  for (const s of props.slice(0, budget)) {
    const roomW = w - 2 * PROP_INSET - s.w
    const roomH = h - PROP_TOP - PROP_INSET - s.h
    if (roomW < 0 || roomH < 0) continue
    for (let tries = 0; tries < 12; tries++) {
      const b = { x: PROP_INSET + Math.floor(rand() * (roomW + 1)), y: PROP_TOP + Math.floor(rand() * (roomH + 1)), w: s.w, h: s.h }
      if (!free(b)) continue
      taken.push(b)
      put(s, b.x, b.y)
      break
    }
  }

  // Fence: side rails, then top and bottom rails over them, then posts.
  const { railH, railV, post } = kit
  for (let y = 0; y < h; y += railV.h) put(railV, 1, y), put(railV, w - 1 - railV.w, y)
  for (let x = 0; x < w; x += railH.w) put(railH, x, 1), put(railH, x, h - 1 - railH.h)
  const gaps = Math.max(1, Math.round((w - post.w) / POST_SPACING))
  for (let i = 0; i <= gaps; i++) {
    const x = Math.round((i * (w - post.w)) / gaps)
    put(post, x, 0)
    put(post, x, h - post.h)
  }
  if (h - 2 * post.h > POST_SPACING) {
    const y = Math.round((h - post.h) / 2)
    put(post, 0, y)
    put(post, w - post.w, y)
  }
  return runs
}
