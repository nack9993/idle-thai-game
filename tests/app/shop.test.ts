import { describe, expect, it } from 'vitest'
import { createShop, PRODUCT_IDS, PRODUCTS, type PurchaseResult, type StoreBackend } from '../../src/app/shop'
import { hasPerk, timeWarpCash } from '../../src/core/perks'
import { createInitialState } from '../../src/core/state'
import type { GameState, PerkId } from '../../src/core/types'

function setup(over: Partial<StoreBackend> = {}) {
  const ref = { s: createInitialState(0) as GameState }
  const asked: string[] = []
  let saves = 0
  const shop = createShop({
    state: () => ref.s,
    backend: {
      purchase: async (id) => {
        asked.push(id)
        return 'bought'
      },
      restore: async () => [],
      ...over,
    },
    changed: () => {},
    save: () => saves++,
  })
  return { ref, shop, asked, saves: () => saves }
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
    const t = setup()
    expect(await t.shop.buy(id)).toEqual({ kind: 'bought', id, cash: null })
    expect(hasPerk(t.ref.s, id)).toBe(true)
    expect(t.saves()).toBe(1)
  })

  it('a time-warp pays its hours of income and can be bought again', async () => {
    const t = setup()
    const before = t.ref.s.cash
    const pay = timeWarpCash(t.ref.s, 12)
    const r = await t.shop.buy('warp12')
    expect(r.kind === 'bought' && r.cash?.eq(pay)).toBe(true)
    await t.shop.buy('warp12')
    expect(t.ref.s.cash.eq(before.add(pay.mul(2)))).toBe(true)
  })

  it('credits the game that is live when the purchase completes', async () => {
    let finish!: (r: PurchaseResult) => void
    const t = setup({ purchase: () => new Promise((r) => (finish = r)) })
    const old = t.ref.s
    const done = t.shop.buy('vip')
    t.ref.s = createInitialState(0)
    finish('bought')
    await done
    expect(hasPerk(t.ref.s, 'vip')).toBe(true)
    expect(hasPerk(old, 'vip')).toBe(false)
  })

  it.each(['cancelled', 'failed'] as const)('%s changes nothing', async (result) => {
    const t = setup({ purchase: async () => result })
    expect(await t.shop.buy('vip')).toEqual({ kind: result })
    expect(hasPerk(t.ref.s, 'vip')).toBe(false)
    expect(t.saves()).toBe(0)
  })

  it('a store that throws counts as failed and frees the shop', async () => {
    const t = setup({ purchase: () => Promise.reject(new Error('offline')) })
    expect(await t.shop.buy('vip')).toEqual({ kind: 'failed' })
    expect(t.shop.busy()).toBeNull()
  })

  it('runs one purchase at a time', async () => {
    let finish!: (r: PurchaseResult) => void
    const t = setup({ purchase: () => new Promise((r) => (finish = r)) })
    const first = t.shop.buy('vip')
    expect(t.shop.busy()).toBe('vip')
    expect(await t.shop.buy('starter')).toEqual({ kind: 'cancelled' })
    expect(await t.shop.restore()).toEqual({ kind: 'cancelled' })
    finish('bought')
    await first
    expect(t.shop.busy()).toBeNull()
    expect(hasPerk(t.ref.s, 'starter')).toBe(false)
  })

  it('never charges for a perk already owned', async () => {
    const t = setup()
    await t.shop.buy('vip')
    expect(t.shop.canBuy('vip')).toBe(false)
    await t.shop.buy('vip')
    expect(t.asked).toEqual(['vip'])
  })

  it('never sells a time-warp that would pay nothing', async () => {
    const t = setup()
    for (const st of Object.values(t.ref.s.stations)) st.level = 0
    expect(t.shop.canBuy('warp4')).toBe(false)
    await t.shop.buy('warp4')
    expect(t.asked).toEqual([])
  })
})

describe('restoring', () => {
  it('brings back owned perks and saves', async () => {
    const t = setup({ restore: async () => ['vip', 'starter'] })
    expect(await t.shop.restore()).toEqual({ kind: 'restored', count: 2 })
    expect(hasPerk(t.ref.s, 'vip') && hasPerk(t.ref.s, 'starter')).toBe(true)
    expect(t.saves()).toBe(1)
  })

  it('says so when there was nothing to restore', async () => {
    expect(await setup().shop.restore()).toEqual({ kind: 'restored', count: 0 })
  })

  it('keeps perks when the store cannot be reached', async () => {
    const t = setup({ restore: () => Promise.reject(new Error('offline')) })
    await t.shop.buy('vip')
    expect(await t.shop.restore()).toEqual({ kind: 'failed' })
    expect(hasPerk(t.ref.s, 'vip')).toBe(true)
  })
})
