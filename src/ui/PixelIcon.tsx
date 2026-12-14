import { hex, type Sprite, spriteRuns } from '../art/pixels'

const cache = new Map<Sprite, preact.JSX.Element[]>()

/** Renders a pixel sprite as crisp SVG; `scale` is CSS pixels per art pixel. */
export function PixelIcon({ sprite, scale = 3, class: cls }: { sprite: Sprite; scale?: number; class?: string }) {
  let rects = cache.get(sprite)
  if (!rects) {
    rects = spriteRuns(sprite).map((r) => <rect key={`${r.x},${r.y}`} x={r.x} y={r.y} width={r.len} height={1} fill={hex(r.color)} />)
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
