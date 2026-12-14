import { signal } from '@preact/signals'
import type { GameController } from '../app/controller'
import type { Decimal } from '../core/decimal'
import type { GameState } from '../core/types'

/** Bumped whenever game state changes; components read it to re-render. */
export const version = signal(0)
export const bump = () => {
  version.value++
}

export type Tab = 'shop' | 'staff' | 'upgrades' | null
export const openTab = signal<Tab>(null)
export const offlineReward = signal<Decimal | null>(null)
export const prestigeOpen = signal(false)

let controllerRef: GameController | null = null
export function setController(c: GameController): void {
  controllerRef = c
}
export function controller(): GameController {
  if (!controllerRef) throw new Error('controller not set')
  return controllerRef
}

/** Runs an action against game state and re-renders. */
export function act<T>(fn: (s: GameState) => T): T {
  const r = controller().dispatch(fn)
  bump()
  return r
}
