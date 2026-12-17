import { beforeEach, describe, expect, it } from 'vitest'
import { GameController } from '../../src/app/controller'
import { createMemoryStore } from '../../src/platform/storage'
import { homeOpen, isNewGame, nameDialog, offlineReward, pendingOffline, setController, shopHeld, startPlaying, storyOpen } from '../../src/ui/store'

let c: GameController

beforeEach(() => {
  c = new GameController(createMemoryStore(), () => 1_000_000)
  setController(c)
  homeOpen.value = true
  isNewGame.value = true
  storyOpen.value = null
  nameDialog.value = null
  pendingOffline.value = null
  offlineReward.value = null
})

describe('a new game waits for the opening', () => {
  it('holds the shop on the title, through the story and while it is named', () => {
    expect(shopHeld()).toBe(true)
    storyOpen.value = 'new'
    expect(shopHeld()).toBe(true)
    storyOpen.value = null
    nameDialog.value = 'start'
    expect(shopHeld()).toBe(true)
  })

  it('sends the first customer as soon as play starts', () => {
    startPlaying()
    expect(shopHeld()).toBe(false)
    const events = c.frame(0.1)
    expect(events.filter((e) => e.type === 'customerArrived')).toHaveLength(1)
    expect(c.state.queue).toHaveLength(1)
  })
})

describe('a saved game', () => {
  beforeEach(() => void (isNewGame.value = false))

  it('keeps running behind the title and a story replay', () => {
    expect(shopHeld()).toBe(false)
    storyOpen.value = 'replay'
    expect(shopHeld()).toBe(false)
  })

  it('keeps its spawn timer when play starts', () => {
    c.state.spawnTimerSec = 1.2
    startPlaying()
    expect(c.state.spawnTimerSec).toBe(1.2)
  })
})
