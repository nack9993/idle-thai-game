import type { VisitorProp } from '../art/characters'
import type { SheetId } from '../art/sheetCustomers'
import type { BoostId } from '../core/types'

/** How a visitor looks: one fixed sheet character per boost, so players learn who brings what. */
export interface VisitorLook {
  /** The sprite sheet they are drawn from; their prop is part of the drawing. */
  sheet: SheetId
  /** The boost's icon in the UI (chips, the visitor card). */
  prop: VisitorProp
}

const LOOKS: Record<BoostId, VisitorLook> = {
  income: { sheet: 'visitorReviewer', prop: 'camera' },
  rush: { sheet: 'visitorGuide', prop: 'flag' },
  speed: { sheet: 'visitorAuntie', prop: 'ladle' },
  cash: { sheet: 'visitorRider', prop: 'box' },
}

export function visitorLook(boost: BoostId): VisitorLook {
  return LOOKS[boost]
}
