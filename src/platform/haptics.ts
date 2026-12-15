import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import type { Cue } from '../app/feedback'

export const HAPTICS_KEY = 'sfi.haptics'

let enabled = true

export function setHapticsEnabled(on: boolean): void {
  enabled = on
}

export function hapticsEnabled(): boolean {
  return enabled
}

/** Stored setting; on unless the player turned it off. */
export const parseHaptics = (raw: string | null): boolean => raw !== 'off'

/** Plays a cue on the device. Fire-and-forget: devices without haptics just do nothing. */
export function hapticSink(cue: Cue): void {
  if (!enabled) return
  void play(cue).catch(() => {})
}

function play(cue: Cue): Promise<void> {
  switch (cue) {
    case 'tap':
    case 'dishReady':
    case 'open':
    case 'close':
    case 'deny':
      return Haptics.selectionChanged()
    case 'cookStart':
    case 'serve':
    case 'visitor':
    case 'harvest':
    case 'plant':
    case 'feed':
    case 'coins':
    case 'boostEnd':
      return Haptics.impact({ style: ImpactStyle.Light })
    case 'buy':
      return Haptics.impact({ style: ImpactStyle.Medium })
    case 'unlock':
    case 'prestige':
    case 'boost':
      return Haptics.notification({ type: NotificationType.Success })
  }
}
