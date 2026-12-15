import { type Gear, type Hair, VISITOR_OUTFITS, type VisitorProp } from '../art/characters'
import type { Palette } from '../art/pixels'
import type { BoostId } from '../core/types'

/** How a visitor looks: one fixed look per boost, so players learn who brings what. */
export interface VisitorLook {
  outfit: Palette
  hair: Hair
  gear: Gear
  prop: VisitorProp
}

const LOOKS: Record<BoostId, VisitorLook> = {
  income: { outfit: VISITOR_OUTFITS.reviewer, hair: 'short', gear: 'plain', prop: 'camera' },
  rush: { outfit: VISITOR_OUTFITS.guide, hair: 'cap', gear: 'plain', prop: 'flag' },
  speed: { outfit: VISITOR_OUTFITS.auntie, hair: 'bowl', gear: 'plain', prop: 'ladle' },
  cash: { outfit: VISITOR_OUTFITS.rider, hair: 'cap', gear: 'backpack', prop: 'box' },
}

export function visitorLook(boost: BoostId): VisitorLook {
  return LOOKS[boost]
}
