/**
 * Night lightmap: a full-dark overlay with warm pools carved out where the stall's
 * lights fall. Baked once per layout at art-pixel resolution; the scene fades it in
 * with the hour, so pixels here describe full night.
 *
 * Light is posterized into a few bands with ordered (Bayer) dithering between them,
 * so the falloff reads as pixel art rather than a smooth airbrush gradient.
 */

export interface Light {
  x: number
  y: number
  /** Horizontal and vertical radius, art pixels. */
  rx: number
  ry: number
  /** 0..1 */
  strength: number
}

/** Deep violet night, darkest outside every pool. */
export const NIGHT_RGB = [26, 18, 56] as const
/** Tungsten bulb light; the color the overlay warms toward inside a pool. */
export const TUNGSTEN_RGB = [255, 150, 60] as const
export const NIGHT_ALPHA = 0.7
/** Overlay alpha at the brightest band: a faint warm cast, not a hole. */
export const LIT_ALPHA = 0.1
export const BANDS = 4

/** Bayer thresholds squeezed toward 0.5, so dithering only fringes each band edge instead of spraying across it. */
const DITHER_SPREAD = 0.2
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => 0.5 + ((v + 0.5) / 16 - 0.5) * DITHER_SPREAD)

/** Combined light 0..1 at a point; overlapping pools add like screens, never past 1. */
export function lightAt(x: number, y: number, lights: readonly Light[]): number {
  let dark = 1
  for (const l of lights) {
    const dx = (x - l.x) / l.rx
    const dy = (y - l.y) / l.ry
    const d = Math.sqrt(dx * dx + dy * dy)
    if (d >= 1) continue
    const f = 1 - d * d * (3 - 2 * d)
    dark *= 1 - l.strength * f
  }
  return 1 - dark
}

/** Light snapped to one of BANDS+1 levels, dithered by pixel position. */
export function bandAt(x: number, y: number, light: number): number {
  const t = BAYER4[(y & 3) * 4 + (x & 3)]
  return Math.min(BANDS, Math.floor(light * BANDS + t)) / BANDS
}

/** Overlay color and alpha at full night for a light level 0..1. */
export function shade(light: number): { rgb: [number, number, number]; alpha: number } {
  // Warmth comes in late: the penumbra stays a dusky violet shade, only the core turns amber.
  const warm = light * light
  const rgb = [0, 1, 2].map((c) => Math.round(NIGHT_RGB[c] + (TUNGSTEN_RGB[c] - NIGHT_RGB[c]) * warm)) as [number, number, number]
  return { rgb, alpha: NIGHT_ALPHA + (LIT_ALPHA - NIGHT_ALPHA) * light }
}

/**
 * Multiply tint that makes a sprite look as if it stood under the overlay at this
 * light level: base*(1-a) + color*a, folded into one per-channel factor.
 */
export function characterTint(light: number, darkness: number): number {
  const { rgb, alpha } = shade(light)
  const a = alpha * Math.min(1, Math.max(0, darkness))
  const [r, g, b] = rgb.map((c) => Math.round(255 * (1 - a + (c / 255) * a)))
  return (r << 16) | (g << 8) | b
}

/** RGBA pixels, row-major, w*h*4. */
export function bakeLightmap(w: number, h: number, lights: readonly Light[]): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const { rgb, alpha } = shade(bandAt(x, y, lightAt(x + 0.5, y + 0.5, lights)))
      const i = (y * w + x) * 4
      out.set(rgb, i)
      out[i + 3] = Math.round(255 * alpha)
    }
  }
  return out
}

/** Where the stall throws light, in art pixels. */
export function stallLights(o: {
  cartX: number
  cartY: number
  cartW: number
  cartH: number
  lanterns: readonly number[]
  lanternY: number
  queueY: number
  banners: readonly number[]
  bannerY: number
}): Light[] {
  const mid = o.cartX + o.cartW / 2
  return [
    // Each bulb under the awning.
    ...o.lanterns.map((x) => ({ x: o.cartX + x, y: o.cartY + o.lanternY, rx: 34, ry: 30, strength: 1 })),
    // Fill across the vendor and the dish trays on the counter.
    { x: mid, y: o.cartY + 58, rx: o.cartW * 0.8, ry: 52, strength: 0.9 },
    // The roof sign.
    { x: mid, y: o.cartY + 4, rx: 58, ry: 18, strength: 0.7 },
    // Spill thrown forward from the counter onto the road, reaching the queue.
    {
      x: mid,
      y: o.cartY + o.cartH - 6,
      rx: o.cartW * 1.05,
      ry: o.queueY - (o.cartY + o.cartH) + 60,
      strength: 0.6,
    },
    // Shop banners across the street glow faintly.
    ...o.banners.map((x) => ({ x, y: o.bannerY, rx: 16, ry: 20, strength: 0.5 })),
  ]
}
