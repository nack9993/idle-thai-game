import { describe, expect, it } from 'vitest'
import { prestige, renameShop } from '../../src/core/actions'
import { LOCATIONS } from '../../src/core/data'
import { D } from '../../src/core/decimal'
import { checksum, deserialize, serialize } from '../../src/core/save'
import { cleanShopName, SHOP_NAME_MAX } from '../../src/core/shopName'
import { createInitialState } from '../../src/core/state'

describe('cleanShopName', () => {
  it('trims, collapses spaces and drops control characters', () => {
    expect(cleanShopName('  ป้า   แดง​ ')).toBe('ป้า แดง')
    expect(cleanShopName('a\nb')).toBe('ab')
  })

  it('caps the length, Thai marks included', () => {
    const long = 'หมูปิ้งป้าแดงอร่อยที่สุดในซอย'
    expect(Array.from(cleanShopName(long)).length).toBe(SHOP_NAME_MAX)
  })
})

describe('shop name in the save', () => {
  it('round-trips', () => {
    const s = createInitialState(0)
    renameShop(s, 'ร้านป้าแดง')
    expect(deserialize(serialize(s))?.shopName).toBe('ร้านป้าแดง')
  })

  it('defaults for saves from before names', () => {
    const data = JSON.parse(JSON.stringify({ ...createInitialState(0), cash: '0', lifetimeEarned: '0', runEarned: '0' }))
    delete data.shopName
    const json = JSON.stringify(data)
    const raw = `{"v":1,"sum":"${checksum(json)}","data":${json}}`
    expect(deserialize(raw)?.shopName).toBe('')
  })

  it('moves with the shop', () => {
    const s = createInitialState(0)
    renameShop(s, 'ร้านป้าแดง')
    s.cash = D(LOCATIONS[1].leaseCost)
    s.runEarned = D(LOCATIONS[1].leaseCost)
    expect(prestige(s, 0)).toBe(true)
    expect(s.shopName).toBe('ร้านป้าแดง')
  })
})
