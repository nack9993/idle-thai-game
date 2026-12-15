import { hex, type Palette, type Sprite, spriteRuns } from '../art/pixels'

const NO_SWAP: Palette = {}
const caches = new WeakMap<Palette, Map<Sprite, preact.JSX.Element[]>>()

/** Renders a pixel sprite as crisp SVG; `scale` is CSS pixels per art pixel, `swap` recolours palette keys. */
export function PixelIcon({ sprite, scale = 3, swap = NO_SWAP, class: cls }: { sprite: Sprite; scale?: number; swap?: Palette; class?: string }) {
  let cache = caches.get(swap)
  if (!cache) caches.set(swap, (cache = new Map()))
  let rects = cache.get(sprite)
  if (!rects) {
    rects = spriteRuns(sprite, swap).map((r) => <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.len} height={1} fill={hex(r.color)} />)
    cache.set(sprite, rects)
  }
  return (
    <svg
      class={cls ? `px-icon ${cls}` : 'px-icon'}
      width={sprite.w * scale}
      height={sprite.h * scale}
      viewBox={`0 0 ${sprite.w} ${sprite.h}`}
      shape-rendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  )
}
