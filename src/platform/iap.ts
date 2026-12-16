import { Capacitor } from '@capacitor/core'
import type { CustomerInfo, PurchasesPackage } from '@revenuecat/purchases-capacitor'
import { PRODUCT_IDS, PRODUCTS, type ProductId, type StoreBackend, type StoreInfo, WARP_IDS } from '../app/shop'
import { isPerkId } from '../core/perks'
import type { PerkId } from '../core/types'

/** RevenueCat's public SDK key for the App Store app; made to ship inside the app, not a secret. */
const REVENUECAT_IOS_KEY = 'appl_UDkAIKvTSNjlNzvrbEWmBisikaN'

/** Entitlement ids in RevenueCat. */
const ENTITLEMENT: Record<PerkId, string> = { vip: 'vip', doubleIncome: 'double_income', starter: 'starter' }

export function toStoreInfo(c: Pick<CustomerInfo, 'entitlements' | 'nonSubscriptionTransactions'>): StoreInfo {
  return {
    perks: (Object.keys(ENTITLEMENT) as PerkId[]).filter((id) => c.entitlements.active[ENTITLEMENT[id]]),
    warps: c.nonSubscriptionTransactions.flatMap((t) => {
      const id = WARP_IDS.find((w) => PRODUCTS[w].storeId === t.productIdentifier)
      return id ? [{ tx: t.transactionIdentifier, id }] : []
    }),
  }
}

/** RevenueCat error codes that are not failures. */
const CANCELLED = '1'
const PENDING = '20'

/**
 * RevenueCat with its own anonymous user: purchases follow the Apple ID through restore, and no
 * account id of ours is shared. The SDK loads and configures on first use.
 */
export function createRevenueCatStore(apiKey: string): StoreBackend {
  let sdk: Promise<typeof import('@revenuecat/purchases-capacitor')> | null = null
  const load = () =>
    (sdk ??= import('@revenuecat/purchases-capacitor').then(async (m) => {
      await m.Purchases.configure({ apiKey })
      return m
    }).catch((e: unknown) => {
      sdk = null // let the next call try again
      throw e
    }))
  let packages: Partial<Record<ProductId, PurchasesPackage>> = {}
  return {
    async prices() {
      const { Purchases } = await load()
      const { current } = await Purchases.getOfferings()
      packages = {}
      const prices: Partial<Record<ProductId, string>> = {}
      for (const p of current?.availablePackages ?? []) {
        const id = PRODUCT_IDS.find((x) => PRODUCTS[x].storeId === p.product.identifier)
        if (!id) continue
        packages[id] = p
        prices[id] = p.product.priceString
      }
      return prices
    },
    async info() {
      const { Purchases } = await load()
      return toStoreInfo((await Purchases.getCustomerInfo()).customerInfo)
    },
    async purchase(id) {
      const aPackage = packages[id]
      if (!aPackage) return { kind: 'failed' }
      const { Purchases } = await load()
      try {
        return { kind: 'bought', info: toStoreInfo((await Purchases.purchasePackage({ aPackage })).customerInfo) }
      } catch (e) {
        const code = String((e as { code?: unknown } | null)?.code)
        return { kind: code === CANCELLED ? 'cancelled' : code === PENDING ? 'pending' : 'failed' }
      }
    },
    async restore() {
      const { Purchases } = await load()
      return toStoreInfo((await Purchases.restorePurchases()).customerInfo)
    },
    onUpdate(cb) {
      void load()
        .then(({ Purchases }) => Purchases.addCustomerInfoUpdateListener(cb))
        .catch(() => {})
    },
  }
}

const MOCK_OWNED_KEY = 'sfi.mockStore.owned'

function readOwned(): PerkId[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(MOCK_OWNED_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter(isPerkId) : []
  } catch {
    return []
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const mockInfo = (): StoreInfo => ({ perks: readOwned(), warps: [] })

/** A store that always sells for free and remembers perks, so restore can be tried too. */
const mockStore: StoreBackend = {
  async prices() {
    return Object.fromEntries(PRODUCT_IDS.map((id) => [id, PRODUCTS[id].price]))
  },
  async info() {
    return mockInfo()
  },
  async purchase(id) {
    await wait(900)
    if (isPerkId(id)) localStorage.setItem(MOCK_OWNED_KEY, JSON.stringify([...new Set([...readOwned(), id])]))
    return { kind: 'bought', info: mockInfo() }
  },
  async restore() {
    await wait(600)
    return mockInfo()
  },
}

function pickStore(): StoreBackend | null {
  if (import.meta.env.VITE_MOCK_STORE === '1') return mockStore
  if (Capacitor.getPlatform() === 'ios') return createRevenueCatStore(REVENUECAT_IOS_KEY)
  return import.meta.env.DEV ? mockStore : null
}

/**
 * The store to sell through, or null to hide the shop: RevenueCat on iOS. The mock gives everything
 * away, so it only runs in a development browser or in a build made with VITE_MOCK_STORE=1.
 */
export const storeBackend: StoreBackend | null = pickStore()
