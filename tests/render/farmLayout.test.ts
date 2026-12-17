import { describe, expect, it } from 'vitest'
import { PLANT_STAGES } from '../../src/art/farmSprites'
import { pensFor } from '../../src/core/data'
import { BADGE_R, badgeScale, FARM_OVERLAY, farmLayout, farmPx, type Insets, NO_INSETS, overlayBands } from '../../src/render/farmLayout'
import { frame, type Rect, uiZoom } from '../../src/render/layout'

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

describe.each([
  [390, 844],
  [430, 932],
])('farmLayout at %i×%i', (w, h) => {
  it('9 plots, 3 pens and 3 objects, none overlapping, all inside the screen above the overlay', () => {
    const L = farmLayout(w, h)
    expect(L.plots).toHaveLength(9)
    const rects = [...Object.values(L.pens), ...L.plots, L.barn, L.compost, L.sign]
    expect(rects).toHaveLength(15)
    for (const r of rects) {
      expect(r.w).toBeGreaterThan(0)
      expect(r.h).toBeGreaterThan(0)
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.w).toBeLessThanOrEqual(w)
      expect(r.y + r.h).toBeLessThan(h - 120)
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j]), `${i} vs ${j}`).toBe(false)
  })

  it('puts pens on top, the field in the middle and the buildings below', () => {
    const L = farmLayout(w, h)
    const pensBottom = Math.max(...Object.values(L.pens).map((r) => r.y + r.h))
    const plotsTop = Math.min(...L.plots.map((r) => r.y))
    const plotsBottom = Math.max(...L.plots.map((r) => r.y + r.h))
    expect(pensBottom).toBeLessThanOrEqual(plotsTop)
    for (const r of [L.barn, L.compost, L.sign]) expect(r.y).toBeGreaterThanOrEqual(plotsBottom)
    // Pig pen left, shrimp pond in the middle, chicken coop right.
    expect(L.pens.pork!.x).toBeLessThan(L.pens.shrimp!.x)
    expect(L.pens.shrimp!.x).toBeLessThan(L.pens.poultry!.x)
  })

  it('lays out two pens at the mall, wider than three', () => {
    const three = farmLayout(w, h)
    const two = farmLayout(w, h, NO_INSETS, pensFor(4))
    expect(Object.keys(two.pens)).toEqual(['crab', 'poultry'])
    expect(two.pens.crab!.w).toBeGreaterThan(three.pens.pork!.w)
  })
})

describe.each([
  [390, 844],
  [430, 932],
])('farmLayout at %i×%i on a notched phone', (w, h) => {
  const insets = { top: 47, bottom: 34 }

  it('stays between the overlay bands and keeps nothing overlapping', () => {
    const L = farmLayout(w, h, insets)
    const z = uiZoom(w, h)
    // Where FarmHud's pantry board ends and its hotbar starts, in screen px.
    const pantryBottom = insets.top + (FARM_OVERLAY.pantryTop + FARM_OVERLAY.pantryH) * z
    const hotbarTop = h - insets.bottom - FARM_OVERLAY.hotbarTop * z
    const rects = [...Object.values(L.pens), ...L.plots, L.barn, L.compost, L.sign]
    for (const r of rects) {
      expect(r.y).toBeGreaterThanOrEqual(pantryBottom)
      expect(r.y + r.h).toBeLessThanOrEqual(hotbarTop)
      expect(r.h).toBeGreaterThan(0)
      expect(r.x + r.w).toBeLessThanOrEqual(w)
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j]), `${i} vs ${j}`).toBe(false)
  })

  it('moves the farm down by the top inset', () => {
    expect(farmLayout(w, h, insets).pens.pork!.y).toBeGreaterThan(farmLayout(w, h).pens.pork!.y)
  })
})

/** Every rect is a real box between the overlay bands, and none overlap. */
function expectSane(w: number, h: number, insets: Insets) {
  const L = farmLayout(w, h, insets)
  const bands = overlayBands(w, h, insets)
  const rects = [...Object.values(L.pens), ...L.plots, L.barn, L.compost, L.sign]
  for (const r of [...rects, L.field]) {
    expect(r.w).toBeGreaterThan(0)
    expect(r.h).toBeGreaterThan(0)
    expect(r.x).toBeGreaterThanOrEqual(0)
    expect(r.x + r.w).toBeLessThanOrEqual(w)
    expect(r.y).toBeGreaterThanOrEqual(bands.top)
    expect(r.y + r.h).toBeLessThanOrEqual(h - bands.bottom)
  }
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlaps(rects[i], rects[j]), `${i} vs ${j}`).toBe(false)
  // The field sits between the pens and the buildings and holds every plot.
  const pensBottom = Math.max(...Object.values(L.pens).map((r) => r.y + r.h))
  expect(L.field.y).toBeGreaterThanOrEqual(pensBottom)
  expect(L.field.y + L.field.h).toBeLessThanOrEqual(L.barn.y)
  for (const p of L.plots) expect(p.y + p.h).toBeLessThanOrEqual(L.field.y + L.field.h)
  return L
}

describe.each([
  [375, 667, { top: 0, bottom: 0 }],
  [375, 667, { top: 20, bottom: 0 }],
  [360, 640, { top: 0, bottom: 0 }],
  [360, 640, { top: 24, bottom: 0 }],
  [414, 736, { top: 20, bottom: 0 }],
])('farmLayout on a short phone, %i×%i, insets %o', (w, h, insets) => {
  it('keeps every rect real and apart, and plots at least 44 px (the tap minimum)', () => {
    const L = expectSane(w, h, insets)
    for (const p of L.plots) {
      expect(p.w).toBeGreaterThanOrEqual(44)
      expect(p.h).toBeGreaterThanOrEqual(44)
    }
    // Pens and buildings shrink, but stay tappable.
    for (const r of [...Object.values(L.pens), L.barn]) expect(r.h).toBeGreaterThanOrEqual(44)
  })
})

describe.each([
  [320, 568, { top: 20, bottom: 0 }],
  [844, 390, { top: 0, bottom: 21 }],
  [667, 375, { top: 0, bottom: 0 }],
])('farmLayout on a screen too short for the farm, %i×%i', (w, h, insets) => {
  it('shrinks everything together: no zero, negative or overlapping rect', () => {
    expectSane(w, h, insets)
  })
})

describe('the seed tray', () => {
  it.each([
    [390, 844, { top: 0, bottom: 0 }],
    [390, 844, { top: 47, bottom: 34 }],
    [430, 932, { top: 59, bottom: 34 }],
    [375, 667, { top: 20, bottom: 0 }],
    [360, 640, { top: 24, bottom: 0 }],
    [320, 568, { top: 20, bottom: 0 }],
    [1280, 800, NO_INSETS],
    [1032, 1376, NO_INSETS],
  ])('opens clear of every plot at %i×%i, insets %o', (w, h, insets) => {
    const trayTop = h - insets.bottom - (FARM_OVERLAY.trayBottom + FARM_OVERLAY.trayH) * uiZoom(w, h)
    for (const p of farmLayout(w, h, insets).plots) expect(p.y + p.h).toBeLessThanOrEqual(trayTop)
  })
})

describe('farmPx', () => {
  const tallestCrop = Math.max(...Object.values(PLANT_STAGES).flatMap((s) => s.map((x) => x.h)))

  it.each([
    [390, 844, 3],
    [430, 932, 3],
  ])('keeps the shop art pixel on a tall phone (%i×%i)', (w, h, dpr) => {
    for (const insets of [{ top: 0, bottom: 0 }, { top: 47, bottom: 34 }]) {
      expect(farmPx(frame(w, h, dpr).px, dpr, farmLayout(w, h, insets))).toBe(frame(w, h, dpr).px)
    }
  })

  it.each([
    [375, 667, 2, { top: 20, bottom: 0 }],
    [360, 640, 3, { top: 24, bottom: 0 }],
    [320, 568, 2, { top: 20, bottom: 0 }],
    [844, 390, 3, { top: 0, bottom: 21 }],
  ])('shrinks the art on a short screen (%i×%i @%ix) until the tallest crop fits its plot', (w, h, dpr, insets) => {
    const L = farmLayout(w, h, insets)
    const px = farmPx(frame(w, h, dpr).px, dpr, L)
    expect(px).toBeLessThan(frame(w, h, dpr).px)
    expect(px).toBeGreaterThan(0)
    // Whole device pixels, so the art stays crisp.
    expect(Number.isInteger(Math.round(px * dpr * 1e6) / 1e6)).toBe(true)
    if (px * dpr > 1) expect(tallestCrop * px).toBeLessThanOrEqual(L.plots[0].h)
  })
})

describe('badgeScale', () => {
  it.each([
    [390, 844, 3, { top: 47, bottom: 34 }],
    [430, 932, 3, { top: 59, bottom: 34 }],
    [375, 667, 2, { top: 20, bottom: 0 }],
    [360, 640, 3, { top: 24, bottom: 0 }],
  ])('keeps the crop badge crisp and small on its plot (%i×%i @%ix)', (w, h, dpr, insets) => {
    const L = farmLayout(w, h, insets)
    const px = farmPx(frame(w, h, dpr).px, dpr, L)
    const unit = px * badgeScale(px, dpr)
    // Whole device pixels, so the icon stays crisp.
    expect(unit * dpr).toBeCloseTo(Math.round(unit * dpr))
    expect(Math.round(unit * dpr)).toBeGreaterThanOrEqual(1)
    expect((2 * BADGE_R + 1) * unit).toBeLessThanOrEqual(L.plots[0].w / 2)
  })

  it('never drops below one device pixel', () => {
    expect(badgeScale(1, 1)).toBe(1)
  })
})

describe('overlayBands', () => {
  it('adds the insets to what the overlay covers', () => {
    const plain = overlayBands(390, 844)
    const notched = overlayBands(390, 844, { top: 47, bottom: 34 })
    expect(notched.top - plain.top).toBeCloseTo(47)
    expect(notched.bottom - plain.bottom).toBeCloseTo(34)
  })
})
