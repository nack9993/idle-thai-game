import { DECOR_ART } from './farmSprites'
import type { Sprite } from './pixels'

/**
 * Shop decor art. Each decor tier picks pieces from here; see src/render/decor.ts
 * for where they stand. The pieces are imported AI art (art-src/decor/decor.jpeg via
 * tools/importFarmArt.ts), sized against the 24×32 characters (a stool reaches their knee,
 * a parasol clears their head).
 */

/** `tile` repeated left to right until it is `w` wide. */
function repeatX(tile: Sprite, w: number): Sprite {
  const rows = tile.rows.map((row) => row.repeat(Math.ceil(w / tile.w)).slice(0, w))
  return { w, h: tile.h, rows, pal: tile.pal }
}

/** Centres of the hanging bulbs in a string-light strip: runs of columns with art below the wire. */
function bulbCentres(s: Sprite): number[] {
  const hangs = (x: number) => s.rows.slice(Math.ceil(s.h / 2)).some((row) => row[x] !== '.')
  const centres: number[] = []
  let start = -1
  for (let x = 0; x <= s.w; x++) {
    if (x < s.w && hangs(x)) {
      if (start < 0) start = x
    } else if (start >= 0) {
      centres.push((start + x) / 2)
      start = -1
    }
  }
  return centres
}

const { stringLights, bunting, ...pieces } = DECOR_ART

export const DECOR = {
  ...pieces,
  stringLights: repeatX(stringLights, 96),
  bunting: repeatX(bunting, 72),
} as const satisfies Record<string, Sprite>

/** Bulb centres along DECOR.stringLights, for the night glow. */
export const LIGHT_BULBS: readonly number[] = bulbCentres(DECOR.stringLights)

export type DecorSpriteId = keyof typeof DECOR
