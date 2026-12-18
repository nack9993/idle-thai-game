import { beforeEach, describe, expect, it } from 'vitest'
import { metCards, queueMetCards } from '../../src/ui/store'

beforeEach(() => {
  metCards.value = []
})

describe('welcome cards for new customers', () => {
  it('queues each customer met by a dish, once', () => {
    queueMetCards([{ type: 'customerMet', character: 'grandma' }, { type: 'customerLeft', customerId: 3 }])
    queueMetCards([{ type: 'customerMet', character: 'grandma' }, { type: 'customerMet', character: 'uniGirl' }])
    expect(metCards.value).toEqual(['grandma', 'uniGirl'])
  })

  it('skips the two customers there from the start', () => {
    queueMetCards([{ type: 'customerMet', character: 'officeMan' }, { type: 'customerMet', character: 'schoolBoy' }])
    expect(metCards.value).toEqual([])
  })
})
