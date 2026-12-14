export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

const GUTTER = 16
const STATION_COUNT = 5
/** Room for the HUD top bar. */
const TOP_BAR = 72
/** Room for the HUD bottom tab bar. */
const BOTTOM_BAR = 88
const QUEUE_COLS = 5

export function stationRect(index: number, viewW: number, viewH: number): Rect {
  const w = (viewW - GUTTER * (STATION_COUNT + 1)) / STATION_COUNT
  const bottom = viewH * 0.45 - GUTTER
  const h = Math.min(bottom - TOP_BAR, w * 2.2)
  return { x: GUTTER + index * (w + GUTTER), y: bottom - h, w, h }
}

/** Customer slots: two rows of five, left to right, in the bottom 40% above the tab bar. */
export function queueSlot(i: number, viewW: number, viewH: number): { x: number; y: number } {
  const col = i % QUEUE_COLS
  const row = Math.floor(i / QUEUE_COLS)
  const top = viewH * 0.6
  const rowH = (viewH - BOTTOM_BAR - top) / 2
  return {
    x: (viewW / QUEUE_COLS) * (col + 0.5),
    y: top + rowH * (row + 0.5),
  }
}
