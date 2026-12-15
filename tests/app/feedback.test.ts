import { describe, expect, it } from 'vitest'
import { type Cue, cuesFromTap, cuesFromTick, Feedback, THROTTLE_MS } from '../../src/app/feedback'
import { D } from '../../src/core/decimal'
import { createInitialState } from '../../src/core/state'

describe('cuesFromTap', () => {
  it('maps a started cook and a serve', () => {
    expect(cuesFromTap([{ type: 'cookStarted', stationId: 'moo-ping', customerId: 1 }])).toEqual(['cookStart'])
    expect(cuesFromTap([{ type: 'served', stationId: 'moo-ping', customerId: 1, amount: D(5), marketCost: D(0) }])).toEqual(['serve'])
  })

  it('maps harvested to the harvest cue', () => {
    expect(cuesFromTap([{ type: 'harvested', from: { plot: 0 }, crop: 'chili', amount: 60 }])).toEqual(['harvest'])
    expect(cuesFromTap([{ type: 'harvested', from: { pen: 'pork' }, crop: 'pork', amount: 60 }])).toEqual(['harvest'])
  })

  it('acknowledges a tap that did nothing', () => {
    expect(cuesFromTap([])).toEqual(['tap'])
  })
})

describe('cuesFromTick', () => {
  it('rings the bell when a visitor arrives', () => {
    expect(cuesFromTick([{ type: 'visitorArrived', boost: 'income' }], createInitialState(0))).toEqual(['visitor'])
  })

  it('marks a boost running out', () => {
    expect(cuesFromTick([{ type: 'boostEnded', boost: 'income' }], createInitialState(0))).toEqual(['boostEnd'])
  })

  const ready = [{ type: 'dishReady' as const, stationId: 'moo-ping' as const, customerId: 1 }]

  it('cues a hand-cooked dish that is ready to serve', () => {
    expect(cuesFromTick(ready, createInitialState(0))).toEqual(['dishReady'])
  })

  it('stays quiet for staff work, so idling does not buzz', () => {
    const chef = createInitialState(0)
    chef.stations['moo-ping'].hasChef = true
    expect(cuesFromTick(ready, chef)).toEqual([])

    const waiter = createInitialState(0)
    waiter.hasWaiter = true
    expect(cuesFromTick(ready, waiter)).toEqual([])

    const s = createInitialState(0)
    expect(
      cuesFromTick(
        [
          { type: 'served', stationId: 'moo-ping', customerId: 1, amount: D(1), marketCost: D(0) },
          { type: 'cookStarted', stationId: 'moo-ping', customerId: 2 },
          { type: 'customerLeft', customerId: 3 },
        ],
        s,
      ),
    ).toEqual([])
  })
})

describe('Feedback', () => {
  it('fans out to every sink and throttles repeats of the same cue', () => {
    let now = 0
    const fb = new Feedback(() => now)
    const a: Cue[] = []
    const b: Cue[] = []
    fb.add((c) => a.push(c))
    fb.add((c) => b.push(c))

    fb.emit('serve')
    fb.emit('serve')
    fb.emit('buy')
    now += THROTTLE_MS
    fb.emit('serve')

    expect(a).toEqual(['serve', 'buy', 'serve'])
    expect(b).toEqual(a)
  })
})
