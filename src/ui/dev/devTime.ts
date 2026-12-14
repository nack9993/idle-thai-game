import { DAY_SEC, DAY_START_HOUR } from '../../core/data'

/** World time on the same day with the clock set to `hour` (0..24). */
export function withHour(worldTimeSec: number, hour: number): number {
  const dayStart = Math.floor(worldTimeSec / DAY_SEC) * DAY_SEC
  const h = ((hour % 24) + 24) % 24
  return dayStart + (((h - DAY_START_HOUR + 24) % 24) / 24) * DAY_SEC
}

/** Extra world seconds to add this frame so the clock runs `scale` times faster. */
export function extraTime(dtSec: number, scale: number): number {
  return scale > 1 ? dtSec * (scale - 1) : 0
}
