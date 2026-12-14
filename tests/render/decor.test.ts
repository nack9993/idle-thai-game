import { describe, expect, it } from 'vitest'
import { DECOR } from '../../src/art/decor'
import { decorFeetY, decorLights, decorPieces, type DecorTiers } from '../../src/render/decor'
import { CART_W, frame, queueSlotArt, SLOT } from '../../src/render/layout'

const NONE: DecorTiers = { seats: 0, promo: 0, tips: 0, shade: 0 }
const MAX: DecorTiers = { seats: 3, promo: 3, tips: 3, shade: 3 }
/** Narrow phone, common phone, tablet. */
const VIEWS: [number, number, number][] = [[320, 640, 2], [390, 844, 3], [1024, 1366, 2]]

const box = (p: ReturnType<typeof decorPieces>[number]) => ({ x0: p.x, x1: p.x + DECOR[p.sprite].w, y1: p.y + DECOR[p.sprite].h })

describe('decor placement', () => {
  it('places nothing before anything is bought', () => {
    expect(decorPieces(NONE, frame(390, 844, 3))).toEqual([])
    expect(decorLights(NONE, frame(390, 844, 3))).toEqual([])
  })

  it('only ever adds pieces as a tier goes up', () => {
    const f = frame(390, 844, 3)
    for (const id of Object.keys(NONE) as (keyof DecorTiers)[]) {
      let prev = 0
      for (let tier = 1; tier <= 3; tier++) {
        const n = decorPieces({ ...NONE, [id]: tier }, f).length
        expect(n, `${id} tier ${tier}`).toBeGreaterThanOrEqual(prev)
        expect(n).toBeGreaterThan(0)
        prev = n
      }
    }
  })

  it('changes the look at every tier', () => {
    const f = frame(390, 844, 3)
    for (const id of Object.keys(NONE) as (keyof DecorTiers)[]) {
      const looks = [1, 2, 3].map((tier) => JSON.stringify(decorPieces({ ...NONE, [id]: tier }, f)))
      expect(new Set(looks).size, id).toBe(3)
    }
  })

  it.each(VIEWS)('stands street pieces in front of the cart, below the counter and ahead of the queue at %ix%i', (w, h, dpr) => {
    const f = frame(w, h, dpr)
    const firstRow = queueSlotArt(0, f).y
    for (const p of decorPieces(MAX, f).filter((p) => p.layer === 'street')) {
      const b = box(p)
      expect(b.x0, p.sprite).toBeGreaterThanOrEqual(0)
      expect(b.x1, p.sprite).toBeLessThanOrEqual(Math.ceil(f.artW))
      expect(p.y, `${p.sprite} covers the dish slots`).toBeGreaterThanOrEqual(f.cartY + SLOT.hitBottom)
      expect(b.y1, p.sprite).toBeLessThan(firstRow)
    }
  })

  it('keeps cart pieces within the cart width', () => {
    for (const p of decorPieces(MAX, frame(390, 844, 3)).filter((p) => p.layer === 'cart')) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x + DECOR[p.sprite].w).toBeLessThanOrEqual(CART_W)
    }
  })

  it('never stands two ground pieces on top of each other', () => {
    const f = frame(390, 844, 3)
    const feet = decorFeetY(f)
    const ground = decorPieces(MAX, f).filter((p) => p.layer === 'street' && box(p).y1 === feet)
    for (let i = 0; i < ground.length; i++) {
      for (let j = i + 1; j < ground.length; j++) {
        const a = box(ground[i])
        const b = box(ground[j])
        const overlap = a.x0 < b.x1 && b.x0 < a.x1
        // A stool may tuck under its own table edge; anything else must not overlap.
        const tucked = [ground[i].sprite, ground[j].sprite].sort().join() === 'stool,table'
        if (!tucked) expect(overlap, `${ground[i].sprite} vs ${ground[j].sprite}`).toBe(false)
      }
    }
  })

  it('draws further-back pieces first', () => {
    const pieces = decorPieces(MAX, frame(390, 844, 3)).filter((p) => p.layer === 'street')
    const feet = pieces.map((p) => box(p).y1)
    expect(feet).toEqual([...feet].sort((a, b) => a - b))
  })

  it('lights the night with the sign, the string lights and the shrine', () => {
    const f = frame(390, 844, 3)
    expect(decorLights({ ...NONE, promo: 1 }, f)).toHaveLength(0)
    expect(decorLights({ ...NONE, promo: 2 }, f)).toHaveLength(1)
    const neon = decorLights({ ...NONE, promo: 3 }, f)[0]
    const box2 = decorLights({ ...NONE, promo: 2 }, f)[0]
    expect(neon.strength).toBeGreaterThan(box2.strength)
    expect(decorLights({ ...NONE, tips: 2 }, f).length).toBeGreaterThan(1)
    expect(decorLights({ ...NONE, tips: 3 }, f).length).toBe(decorLights({ ...NONE, tips: 2 }, f).length + 1)
  })
})
