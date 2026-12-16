import { describe, expect, it } from 'vitest'
import { toStoreInfo } from '../../src/platform/iap'

type Info = Parameters<typeof toStoreInfo>[0]

describe('RevenueCat customer info', () => {
  it('maps active entitlements to perks and time-warp transactions to warps', () => {
    const info = {
      entitlements: { all: {}, active: { double_income: {}, vip: {} } },
      nonSubscriptionTransactions: [
        { transactionIdentifier: 'a', productIdentifier: 'com.rimtang.game.vip' },
        { transactionIdentifier: 'b', productIdentifier: 'com.rimtang.game.warp_12h' },
      ],
    } as unknown as Info
    expect(toStoreInfo(info)).toEqual({ perks: ['vip', 'doubleIncome'], warps: [{ tx: 'b', id: 'warp12' }] })
  })
})
