/**
 * Lays a pen out at any size: tiled floor, a seeded scatter of props (big ones first), then the
 * fence (rails tiled along the edges, posts at the corners and spaced along the long sides).
 * Pure: returns colour runs in pen-local art pixels, clipped to the pen.
 */
import type { PenDecor } from '../art/penDecor'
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

/** Pen area (art px²) per big prop. */
const AREA_PER_BIG = 1500
/** Pen area (art px²) per small prop. */
const AREA_PER_SMALL = 320

type Box = { x: number; y: number; w: number; h: number }

/** What a pen is drawn from: fence pieces, a floor tile and props. */
export interface PenLook {
  fence: Pick<PenKit, 'post' | 'railH' | 'railV'>
  floor: Sprite
  floorAlt?: Sprite
  big: readonly Sprite[]
  small: readonly Sprite[]
}

/** A pen look from AI pen decor, with `fence` from a pen kit and `grass` for pens without a floor of their own. */
export function penLookOf(fence: PenKit, decor: PenDecor, grass: Sprite): PenLook {
  return { fence, floor: decor.floor ?? grass, floorAlt: decor.floorAlt, big: decor.big, small: decor.small }
}

/** A pen look wholly from an old-style pen kit (its pools are the big props). */
export function penLookOfKit(kit: PenKit): PenLook {
  return { fence: kit, floor: kit.floor, floorAlt: kit.floorAlt, big: [kit.poolBig, kit.poolSmall], small: [kit.rock, kit.weed, kit.shell, kit.wood, kit.pebble] }
}

export function penKitRuns(look: PenLook, w: number, h: number, seed: number): Run[] {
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
  const { floor, floorAlt } = look
  for (let y = 0; y < h; y += floor.h) for (let x = 0; x < w; x += floor.w) put(floorAlt && rand() < ALT_FLOOR ? floorAlt : floor, x, y)

  // Props: big ones first, then small ones in turn, each at a free random spot; ones that find no room are skipped.
  const nBig = Math.min(look.big.length, Math.max(1, Math.floor((w * h) / AREA_PER_BIG)))
  const nSmall = look.small.length === 0 ? 0 : Math.max(2, Math.floor((w * h) / AREA_PER_SMALL))
  const props = [...look.big.slice(0, nBig), ...Array.from({ length: nSmall }, (_, i) => look.small[i % look.small.length])]
  const taken: Box[] = []
  const free = (b: Box) => taken.every((t) => b.x + b.w + 1 <= t.x || t.x + t.w + 1 <= b.x || b.y + b.h + 1 <= t.y || t.y + t.h + 1 <= b.y)
  for (const s of props) {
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
  const { railH, railV, post } = look.fence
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
