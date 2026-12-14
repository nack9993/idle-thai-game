import { DAY_SEC, DAY_START_HOUR } from './data'

/** 1-based day count for a world time in seconds. */
export function dayNumber(worldTimeSec: number): number {
  return Math.floor(worldTimeSec / DAY_SEC) + 1
}

/** Clock hour in [0, 24) for a world time in seconds. */
export function hourOfDay(worldTimeSec: number): number {
  const t = (((worldTimeSec % DAY_SEC) + DAY_SEC) % DAY_SEC) / DAY_SEC
  return (DAY_START_HOUR + t * 24) % 24
}

const smooth = (x: number) => x * x * (3 - 2 * x)

/** 0 in full daylight (07–17), 1 at night (19–05), smooth ramps at dusk and dawn. */
export function darkness(hour: number): number {
  if (hour >= 7 && hour <= 17) return 0
  if (hour > 17 && hour < 19) return smooth((hour - 17) / 2)
  if (hour > 5 && hour < 7) return smooth((7 - hour) / 2)
  return 1
}

export function isNight(hour: number): boolean {
  return darkness(hour) >= 0.5
}
