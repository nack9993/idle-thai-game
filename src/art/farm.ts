/**
 * Farm sprites. The art is imported from art-src/farm/ by tools/importFarmArt.ts into farmSprites.ts;
 * this module adds what the scene needs on top. Pure data: no Pixi or DOM imports.
 */
import type { PlantId } from '../core/types'
import { PLANT_STAGES } from './farmSprites'
import type { Sprite } from './pixels'

export { ANIMAL, ANIMAL_STEP, BARN, COMPOST, FARMHAND, HARVEST_FLOUR, HIRE_SIGN, INGREDIENT, PLANT_STAGES, PLOT_HOLE, PRICE_SIGN, TREE, TREE_FRUIT } from './farmSprites'

export type PlantStage = 0 | 1 | 2 | 3

/** Ripe look of each crop (its last stage). */
export const PLANT_RIPE = Object.fromEntries(Object.entries(PLANT_STAGES).map(([id, stages]) => [id, stages[3]])) as Record<PlantId, Sprite>

/** Growth stage for a plot's progress (0..1, 1 = ripe): seed, sprout, growing, ripe. */
export function plantStage(progress: number): PlantStage {
  if (progress >= 1) return 3
  if (progress >= 0.5) return 2
  if (progress >= 0.15) return 1
  return 0
}
