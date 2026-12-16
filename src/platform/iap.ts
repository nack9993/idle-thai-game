import type { StoreBackend } from '../app/shop'
import { isPerkId } from '../core/perks'
import type { PerkId } from '../core/types'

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

/** A store that always sells for free and remembers perks, so restore can be tried too. */
const mockStore: StoreBackend = {
  async purchase(id) {
    await wait(900)
    if (isPerkId(id)) localStorage.setItem(MOCK_OWNED_KEY, JSON.stringify([...new Set([...readOwned(), id])]))
    return 'bought'
  },
  async restore() {
    await wait(600)
    return readOwned()
  },
}

/**
 * The store to sell through, or null to hide the shop. RevenueCat plugs in here. The mock gives
 * everything away, so it only runs in development or in a build made with VITE_MOCK_STORE=1.
 */
export const storeBackend: StoreBackend | null =
  import.meta.env.DEV || import.meta.env.VITE_MOCK_STORE === '1' ? mockStore : null
