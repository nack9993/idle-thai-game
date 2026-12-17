import type { Decimal } from '../core/decimal'
import { grantPerk, grantTimeWarp, hasPerk, timeWarpCash, timeWarpDishes } from '../core/perks'
import type { GameState, PerkId } from '../core/types'
import type { KeyValueStore } from '../platform/storage'

export type WarpId = 'warp4' | 'warp12' | 'warp24'
export type ProductId = PerkId | WarpId

export interface Product {
  /** Product id in App Store Connect; fixed forever once created there. */
  storeId: string
  /** Thai store price; only the mock store shows it, a real store reports its own. */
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

/** What the store account has bought. */
export interface StoreInfo {
  perks: PerkId[]
  /** Every time-warp ever bought, by store transaction. */
  warps: { tx: string; id: WarpId }[]
}

export type PurchaseResult =
  | { kind: 'bought'; info: StoreInfo }
  | { kind: 'cancelled' }
  /** Waiting for approval outside the app (Ask to Buy); it arrives later through `sync`. */
  | { kind: 'pending' }
  | { kind: 'failed' }

/** The platform's store: RevenueCat on iOS, a mock in development. */
export interface StoreBackend {
  /** Localized prices of the products that can be bought now. */
  prices(): Promise<Partial<Record<ProductId, string>>>
  info(): Promise<StoreInfo>
  purchase(id: ProductId): Promise<PurchaseResult>
  restore(): Promise<StoreInfo>
  /** Calls back when purchases change outside `purchase`, e.g. an approved Ask to Buy. */
  onUpdate?(cb: () => void): void
}

/** What a time-warp paid out. */
export interface WarpPay {
  cash: Decimal
  dishes: number
  hours: number
}

export type ShopOutcome =
  | { kind: 'bought'; id: ProductId; /** Null for a perk. */ paid: WarpPay | null }
  | { kind: 'restored'; count: number }
  /** Nothing happened and there is nothing to tell the player. */
  | { kind: 'cancelled' }
  | { kind: 'pending' }
  | { kind: 'failed' }

export interface ShopDeps {
  state: () => GameState
  store: KeyValueStore
  backend: StoreBackend
  /** Prices, busy state or game state changed: re-render. */
  changed: () => void
  save: () => Promise<void>
  /** A time-warp paid for earlier (the app died, or approval took a while) was credited just now. */
  recovered: (paid: WarpPay) => void
}

/** Store transactions of time-warps already credited on this device, as a JSON list. */
export const CREDITED_KEY = 'sfi.iap.credited'

function payWarp(s: GameState, id: WarpId): WarpPay {
  const hours = WARP_HOURS[id]
  return { cash: grantTimeWarp(s, hours), dishes: timeWarpDishes(s, hours), hours }
}

/**
 * Buys and restores store products. One request at a time, and nothing is charged that would
 * give the player nothing: a perk already owned, or a time-warp while the shop earns zero.
 *
 * Perks are only ever added: the store account may differ from the one a cloud save was bought on.
 * Time-warps are credited once per transaction, so one charged just before the app died is paid on
 * the next `sync`. The first contact with the store marks its whole history as credited, or a
 * reinstall would pay old time-warps again.
 */
export function createShop(deps: ShopDeps) {
  let busy: ProductId | 'restore' | null = null
  let prices: Partial<Record<ProductId, string>> = {}
  /** Null until the ledger is read or started. */
  let credited: Set<string> | null = null

  const price = (id: ProductId): string | null => prices[id] ?? null
  const canBuy = (id: ProductId): boolean =>
    price(id) !== null && (isWarp(id) ? timeWarpCash(deps.state(), WARP_HOURS[id]).gt(0) : !hasPerk(deps.state(), id))

  async function readLedger(): Promise<void> {
    if (credited) return
    try {
      const list: unknown = JSON.parse((await deps.store.get(CREDITED_KEY)) ?? 'null')
      if (Array.isArray(list)) credited ??= new Set(list.map(String))
    } catch {
      // Damaged: start over from the store's history.
    }
  }

  /** Writes the ledger, adding every transaction in `info`. */
  async function writeLedger(info: StoreInfo | null): Promise<void> {
    credited ??= new Set()
    for (const w of info?.warps ?? []) credited.add(w.tx)
    await deps.store.set(CREDITED_KEY, JSON.stringify([...credited]))
  }

  function addPerks(info: StoreInfo): boolean {
    const s = deps.state()
    const missing = info.perks.filter((id) => !hasPerk(s, id))
    for (const id of missing) grantPerk(s, id)
    return missing.length > 0
  }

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

  async function syncPurchases(): Promise<void> {
    await readLedger()
    const info = await deps.backend.info()
    // A running purchase or restore settles its own transactions.
    if (busy) return
    let dirty = addPerks(info)
    const first = !credited
    if (credited) {
      const s = deps.state()
      for (const w of info.warps) {
        // One that would pay nothing yet waits for a later sync.
        if (credited.has(w.tx) || !timeWarpCash(s, WARP_HOURS[w.id]).gt(0)) continue
        credited.add(w.tx)
        deps.recovered(payWarp(s, w.id))
        dirty = true
      }
    }
    if (dirty) await deps.save()
    if (dirty || first) await writeLedger(first ? info : null)
  }

  async function loadPrices(): Promise<void> {
    if (PRODUCT_IDS.every((id) => prices[id])) return
    prices = await deps.backend.prices()
  }

  return {
    busy: () => busy,
    price,
    canBuy,
    /** Brings prices and purchases up to date; safe to call often. Never rejects: offline, the next call catches up. */
    async sync(): Promise<void> {
      await Promise.all([loadPrices().catch(() => {}), syncPurchases().catch(() => {})])
      deps.changed()
    },
    async buy(id: ProductId): Promise<ShopOutcome> {
      if (!canBuy(id)) return { kind: 'cancelled' }
      return run(id, async () => {
        // The ledger must exist before money moves, or a lost time-warp could not be told from history.
        if (!credited) {
          await readLedger()
          if (!credited) await writeLedger(await deps.backend.info())
        }
        const result = await deps.backend.purchase(id)
        if (result.kind !== 'bought') return result
        // Read the state only now: a cloud save may have replaced it while the store was open.
        const s = deps.state()
        let paid: WarpPay | null = null
        if (isWarp(id)) paid = payWarp(s, id)
        else grantPerk(s, id)
        await deps.save()
        await writeLedger(result.info)
        return { kind: 'bought', id, paid }
      })
    },
    restore: () =>
      run('restore', async () => {
        await readLedger()
        const info = await deps.backend.restore()
        if (addPerks(info)) await deps.save()
        // Restoring can bring in the history of another install; those time-warps were paid there.
        await writeLedger(info)
        return { kind: 'restored', count: info.perks.length }
      }),
  }
}

export type Shop = ReturnType<typeof createShop>
