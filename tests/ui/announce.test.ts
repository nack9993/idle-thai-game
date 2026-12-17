import { beforeEach, describe, expect, it } from 'vitest'
import { D } from '../../src/core/decimal'
import { announce } from '../../src/ui/GiftShop'
import { giftShopOpen, shopNotice } from '../../src/ui/store'

beforeEach(() => {
  giftShopOpen.value = true
  shopNotice.value = null
})

describe('how a purchase ends', () => {
  it('a time-warp closes the store and shows the cash it paid', () => {
    announce({ kind: 'bought', id: 'warp4', paid: { cash: D(6723), dishes: 4800, hours: 4 } })
    expect(giftShopOpen.value).toBe(false)
    expect(shopNotice.value).toMatchObject({ ok: true, cash: '+฿6,723' })
    expect(shopNotice.value?.body).toContain('4,800')
  })

  it('a perk keeps the store open, where it now shows as owned', () => {
    announce({ kind: 'bought', id: 'vip', paid: null })
    expect(giftShopOpen.value).toBe(true)
    expect(shopNotice.value?.ok).toBe(true)
    expect(shopNotice.value?.cash).toBeUndefined()
  })

  it.each(['cancelled', 'pending', 'failed'] as const)('%s keeps the store open', (kind) => {
    announce({ kind })
    expect(giftShopOpen.value).toBe(true)
    expect(shopNotice.value?.cash).toBeUndefined()
  })
})
