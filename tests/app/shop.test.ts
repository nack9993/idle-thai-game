import { describe, expect, it } from 'vitest'
import { createShop, PRODUCT_IDS, PRODUCTS, type PurchaseResult, type StoreBackend, type StoreInfo } from '../../src/app/shop'
import { hasPerk, timeWarpCash, timeWarpDishes } from '../../src/core/perks'
import { createInitialState } from '../../src/core/state'
import type { GameState, PerkId } from '../../src/core/types'
import { createMemoryStore } from '../../src/platform/storage'

const NO_INFO: StoreInfo = { perks: [], warps: [] }
const bought = (info: Partial<StoreInfo> = {}): PurchaseResult => ({ kind: 'bought', info: { ...NO_INFO, ...info } })
const PRICES = Object.fromEntries(PRODUCT_IDS.map((id) => [id, PRODUCTS[id].price]))

function setup(over: Partial<StoreBackend> = {}, store = createMemoryStore()) {
  const ref = { s: createInitialState(0) as GameState }
  const asked: string[] = []
  const recovered: string[] = []
  let saves = 0
  const shop = createShop({
    state: () => ref.s,
    store,
    backend: {
      prices: async () => PRICES,
      info: async () => NO_INFO,
      purchase: async (id) => {
        asked.push(id)
        return bought()
      },
      restore: async () => NO_INFO,
      ...over,
    },
    changed: () => {},
    save: async () => void saves++,
    recovered: (paid) => recovered.push(paid.cash.toString()),
  })
  return { ref, shop, store, asked, recovered, saves: () => saves }
}

/** A shop that has loaded its prices, as after boot. */
async function ready(over: Partial<StoreBackend> = {}, store = createMemoryStore()) {
  const t = setup(over, store)
  await t.shop.sync()
  return t
}

describe('products', () => {
  it('use the App Store product ids', () => {
    expect(PRODUCT_IDS.map((id) => PRODUCTS[id].storeId)).toEqual([
      'com.rimtang.game.starter',
      'com.rimtang.game.vip',
      'com.rimtang.game.double_income',
      'com.rimtang.game.warp_4h',
      'com.rimtang.game.warp_12h',
      'com.rimtang.game.warp_24h',
    ])
  })
})

describe('buying', () => {
  it.each(['starter', 'vip', 'doubleIncome'] as PerkId[])('%s grants its perk and saves', async (id) => {
    const t = await ready()
    expect(await t.shop.buy(id)).toEqual({ kind: 'bought', id, paid: null })
    expect(hasPerk(t.ref.s, id)).toBe(true)
    expect(t.saves()).toBe(1)
  })

  it('a time-warp pays its hours of income and can be bought again', async () => {
    const t = await ready()
    const before = t.ref.s.cash
    const pay = timeWarpCash(t.ref.s, 12)
    const r = await t.shop.buy('warp12')
    expect(r.kind === 'bought' && r.paid?.cash.eq(pay)).toBe(true)
    expect(r.kind === 'bought' && r.paid).toMatchObject({ hours: 12, dishes: timeWarpDishes(t.ref.s, 12) })
    await t.shop.buy('warp12')
    expect(t.ref.s.cash.eq(before.add(pay.mul(2)))).toBe(true)
  })

  it('credits the game that is live when the purchase completes', async () => {
    let finish!: (r: PurchaseResult) => void
    const t = await ready({ purchase: () => new Promise((r) => (finish = r)) })
    const old = t.ref.s
    const done = t.shop.buy('vip')
    await Promise.resolve()
    t.ref.s = createInitialState(0)
    finish(bought())
    await done
    expect(hasPerk(t.ref.s, 'vip')).toBe(true)
    expect(hasPerk(old, 'vip')).toBe(false)
  })

  it.each(['cancelled', 'pending', 'failed'] as const)('%s changes nothing', async (result) => {
    const t = await ready({ purchase: async () => ({ kind: result }) })
    expect(await t.shop.buy('vip')).toEqual({ kind: result })
    expect(hasPerk(t.ref.s, 'vip')).toBe(false)
    expect(t.saves()).toBe(0)
  })

  it('a store that throws counts as failed and frees the shop', async () => {
    const t = await ready({ purchase: () => Promise.reject(new Error('offline')) })
    expect(await t.shop.buy('vip')).toEqual({ kind: 'failed' })
    expect(t.shop.busy()).toBeNull()
  })

  it('runs one purchase at a time', async () => {
    let finish!: (r: PurchaseResult) => void
    const t = await ready({ purchase: () => new Promise((r) => (finish = r)) })
    const first = t.shop.buy('vip')
    expect(t.shop.busy()).toBe('vip')
    expect(await t.shop.buy('starter')).toEqual({ kind: 'cancelled' })
    expect(await t.shop.restore()).toEqual({ kind: 'cancelled' })
    finish(bought())
    await first
    expect(t.shop.busy()).toBeNull()
    expect(hasPerk(t.ref.s, 'starter')).toBe(false)
  })

  it('never charges for a perk already owned', async () => {
    const t = await ready()
    await t.shop.buy('vip')
    expect(t.shop.canBuy('vip')).toBe(false)
    await t.shop.buy('vip')
    expect(t.asked).toEqual(['vip'])
  })

  it('never sells a time-warp that would pay nothing', async () => {
    const t = await ready()
    for (const st of Object.values(t.ref.s.stations)) st.level = 0
    expect(t.shop.canBuy('warp4')).toBe(false)
    await t.shop.buy('warp4')
    expect(t.asked).toEqual([])
  })
})

describe('restoring', () => {
  it('brings back owned perks and saves', async () => {
    const t = await ready({ restore: async () => ({ perks: ['vip', 'starter'], warps: [] }) })
    expect(await t.shop.restore()).toEqual({ kind: 'restored', count: 2 })
    expect(hasPerk(t.ref.s, 'vip') && hasPerk(t.ref.s, 'starter')).toBe(true)
    expect(t.saves()).toBe(1)
  })

  it('says so when there was nothing to restore', async () => {
    expect(await (await ready()).shop.restore()).toEqual({ kind: 'restored', count: 0 })
  })

  it('keeps perks when the store cannot be reached', async () => {
    const t = await ready({ restore: () => Promise.reject(new Error('offline')) })
    await t.shop.buy('vip')
    expect(await t.shop.restore()).toEqual({ kind: 'failed' })
    expect(hasPerk(t.ref.s, 'vip')).toBe(true)
  })
})

describe('prices', () => {
  it('come from the store, and nothing can be bought without one', async () => {
    const t = setup({ prices: async () => ({ vip: '$5.99' }) })
    expect(t.shop.price('vip')).toBeNull()
    expect(t.shop.canBuy('vip')).toBe(false)
    await t.shop.sync()
    expect(t.shop.price('vip')).toBe('$5.99')
    expect(t.shop.canBuy('vip')).toBe(true)
    expect(t.shop.canBuy('starter')).toBe(false)
  })

  it('load on a later sync after the first one failed', async () => {
    let online = false
    const t = setup({ prices: async () => (online ? PRICES : Promise.reject(new Error('offline'))) })
    await t.shop.sync()
    expect(t.shop.canBuy('vip')).toBe(false)
    online = true
    await t.shop.sync()
    expect(t.shop.canBuy('vip')).toBe(true)
  })
})

describe('syncing with the store', () => {
  const warp = { tx: 'T1', id: 'warp4' as const }

  it('gives a replaced game its perks back', async () => {
    const t = await ready({ info: async () => ({ perks: ['vip'], warps: [] }) })
    t.ref.s = createInitialState(0)
    await t.shop.sync()
    expect(hasPerk(t.ref.s, 'vip')).toBe(true)
  })

  it('pays a time-warp that was charged but never delivered, once', async () => {
    let info = NO_INFO
    const t = await ready({ info: async () => info })
    info = { perks: [], warps: [warp] }
    const before = t.ref.s.cash
    const pay = timeWarpCash(t.ref.s, 4)
    await t.shop.sync()
    await t.shop.sync()
    expect(t.ref.s.cash.eq(before.add(pay))).toBe(true)
    expect(t.recovered).toEqual([pay.toString()])
    const again = await ready({ info: async () => info }, t.store)
    expect(again.recovered).toEqual([])
  })

  it('does not pay old time-warps again on a fresh install', async () => {
    const t = await ready({ info: async () => ({ perks: [], warps: [warp] }) })
    expect(t.recovered).toEqual([])
  })

  it('does not pay restored time-warps again', async () => {
    const info = { perks: [], warps: [warp] }
    let restored = false
    const t = await ready({ info: async () => (restored ? info : NO_INFO), restore: async () => ((restored = true), info) })
    await t.shop.restore()
    await t.shop.sync()
    expect(t.recovered).toEqual([])
  })

  it('does not pay a normal purchase twice', async () => {
    let info = NO_INFO
    const t = await ready({ info: async () => info, purchase: async () => bought((info = { perks: [], warps: [warp] })) })
    await t.shop.buy('warp4')
    await t.shop.sync()
    expect(t.recovered).toEqual([])
  })

  it('leaves a running purchase alone', async () => {
    let finish!: (r: PurchaseResult) => void
    let info = NO_INFO
    const t = await ready({ info: async () => info, purchase: () => new Promise((r) => (finish = r)) })
    const buying = t.shop.buy('warp4')
    await Promise.resolve()
    info = { perks: [], warps: [warp] }
    await t.shop.sync()
    expect(t.recovered).toEqual([])
    finish(bought(info))
    await buying
    expect(t.recovered).toEqual([])
  })

  it('changes nothing while the store is unreachable', async () => {
    const t = await ready({ info: () => Promise.reject(new Error('offline')) })
    expect(t.ref.s.perks).toEqual({})
    expect(t.saves()).toBe(0)
  })
})
