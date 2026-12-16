import type { Decimal } from '../core/decimal'
import { grantPerk, grantTimeWarp, hasPerk, timeWarpCash } from '../core/perks'
import type { GameState, PerkId } from '../core/types'

export type WarpId = 'warp4' | 'warp12' | 'warp24'
export type ProductId = PerkId | WarpId

export interface Product {
  /** Product id in App Store Connect; fixed forever once created there. */
  storeId: string
  /** Thai store price, shown until the store reports a localized one. */
  price: string
}

export const PRODUCTS: Record<ProductId, Product> = {
  starter: { storeId: 'com.rimtang.game.starter', price: '฿39' },
  vip: { storeId: 'com.rimtang.game.vip', price: '฿199' },
  doubleIncome: { storeId: 'com.rimtang.game.double_income', price: '฿249' },
  warp4: { storeId: 'com.rimtang.game.warp_4h', price: '฿35' },
  warp12: { storeId: 'com.rimtang.game.warp_12h', price: '฿99' },
  warp24: { storeId: 'com.rimtang.game.warp_24h', price: '฿169' },
}
export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[]

export const WARP_HOURS: Record<WarpId, number> = { warp4: 4, warp12: 12, warp24: 24 }
export const WARP_IDS = Object.keys(WARP_HOURS) as WarpId[]

function isWarp(id: ProductId): id is WarpId {
  return id in WARP_HOURS
}

export type PurchaseResult = 'bought' | 'cancelled' | 'failed'

/** The platform's store: RevenueCat on iOS, a mock in development. */
export interface StoreBackend {
  purchase(id: ProductId): Promise<PurchaseResult>
  /** Perks the store account owns. */
  restore(): Promise<PerkId[]>
}

export type ShopOutcome =
  | { kind: 'bought'; id: ProductId; /** Paid out by a time-warp. */ cash: Decimal | null }
  | { kind: 'restored'; count: number }
  /** Nothing happened and there is nothing to tell the player. */
  | { kind: 'cancelled' }
  | { kind: 'failed' }

export interface ShopDeps {
  state: () => GameState
  backend: StoreBackend
  /** Busy state or game state changed: re-render. */
  changed: () => void
  save: () => void
}

/**
 * Buys and restores store products. One request at a time, and nothing is charged that would
 * give the player nothing: a perk already owned, or a time-warp while the shop earns zero.
 */
export function createShop(deps: ShopDeps) {
  let busy: ProductId | 'restore' | null = null

  const canBuy = (id: ProductId): boolean =>
    isWarp(id) ? timeWarpCash(deps.state(), WARP_HOURS[id]).gt(0) : !hasPerk(deps.state(), id)

  async function run(what: ProductId | 'restore', job: () => Promise<ShopOutcome>): Promise<ShopOutcome> {
    if (busy) return { kind: 'cancelled' }
    busy = what
    deps.changed()
    try {
      return await job()
    } catch {
      return { kind: 'failed' }
    } finally {
      busy = null
      deps.changed()
    }
  }

  return {
    busy: () => busy,
    canBuy,
    async buy(id: ProductId): Promise<ShopOutcome> {
      if (!canBuy(id)) return { kind: 'cancelled' }
      return run(id, async () => {
        const result = await deps.backend.purchase(id)
        if (result !== 'bought') return { kind: result }
        // Read the state only now: a cloud save may have replaced it while the store was open.
        const s = deps.state()
        let cash: Decimal | null = null
        if (isWarp(id)) cash = grantTimeWarp(s, WARP_HOURS[id])
        else grantPerk(s, id)
        deps.save()
        return { kind: 'bought', id, cash }
      })
    },
    restore: () =>
      run('restore', async () => {
        const ids = await deps.backend.restore()
        for (const id of ids) grantPerk(deps.state(), id)
        if (ids.length) deps.save()
        return { kind: 'restored', count: ids.length }
      }),
  }
}

export type Shop = ReturnType<typeof createShop>
