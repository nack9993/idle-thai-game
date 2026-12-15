import { INGREDIENT_IDS } from '../../src/core/data'
import type { GameState } from '../../src/core/types'

/** Fills every pantry shelf so dishes pay in full and tests can assert plain amounts. */
export function stock(s: GameState, n = 1000): GameState {
  for (const id of INGREDIENT_IDS) s.pantry[id] = n
  return s
}

/** Empties every pantry shelf, undoing the starter stock a new game opens with. */
export function emptyPantry(s: GameState): GameState {
  for (const id of INGREDIENT_IDS) s.pantry[id] = 0
  return s
}

/**
 * Opens every station at ตึกแถว (rice, poultry, pork, basil, shrimp, lemongrass, lime, cucumber, coffee all in use) with an empty
 * pantry, so farm tests can sow and feed those freely.
 */
export function openMenu(s: GameState): GameState {
  s.locationIndex = 2
  for (const st of Object.values(s.stations)) st.level = Math.max(1, st.level)
  return emptyPantry(s)
}
