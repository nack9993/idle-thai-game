import { INGREDIENT_IDS } from '../../src/core/data'
import type { GameState } from '../../src/core/types'

/** Fills every pantry shelf so dishes pay in full and tests can assert plain amounts. */
export function stock(s: GameState, n = 1000): GameState {
  for (const id of INGREDIENT_IDS) s.pantry[id] = n
  return s
}
