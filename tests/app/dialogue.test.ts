import { describe, expect, it } from 'vitest'
import {
  type DialoguePos,
  historyUpTo,
  lineAt,
  lineCount,
  nextPos,
  nextScenePos,
  parseSave,
  serializeSave,
  stageAt,
  START,
} from '../../src/app/dialogue'
import { CHARACTERS } from '../../src/story/characters'
import { OPENING } from '../../src/story/opening'
import type { Story } from '../../src/story/types'

const TINY: Story = {
  id: 'tiny',
  scenes: [
    {
      id: 'a',
      title: { th: 'ก', en: 'A' },
      background: 'street-day',
      characters: [{ id: 'chef' }],
      dialogues: [
        { speaker: 'chef', text: { th: '1', en: '1' }, expression: 'smile' },
        { speaker: 'police', text: { th: '2', en: '2' }, react: { chef: 'surprised' } },
        { speaker: null, text: { th: '3', en: '3' }, exit: ['police'], background: 'street-evening' },
      ],
    },
    { id: 'empty', title: { th: '', en: '' }, background: 'street-day', characters: [], dialogues: [] },
    {
      id: 'b',
      title: { th: 'ข', en: 'B' },
      background: 'new-cart',
      characters: [{ id: 'partner', position: 'center' }],
      dialogues: [{ speaker: 'partner', text: { th: '4', en: '4' }, position: 'left' }],
    },
  ],
}

function walk(story: Story): DialoguePos[] {
  const out: DialoguePos[] = []
  let p: DialoguePos | 'end' = START
  while (p !== 'end' && out.length < 500) {
    out.push(p)
    p = nextPos(story, p)
  }
  return out
}

describe('dialogue engine', () => {
  it('walks every line once, skipping empty scenes, then ends', () => {
    expect(walk(TINY).map((p) => lineAt(TINY, p)!.text.en)).toEqual(['1', '2', '3', '4'])
  })

  it('starts each scene with its cast at their defaults', () => {
    const s = stageAt(TINY, { scene: 2, line: 0 })
    expect(s.background).toBe('new-cart')
    expect(s.actors).toEqual([{ id: 'partner', position: 'left', expression: CHARACTERS.partner.defaultExpression, pose: null }])
  })

  it('changes the speaker, brings unseen speakers on, applies reactions and exits', () => {
    const one = stageAt(TINY, { scene: 0, line: 0 })
    expect(one.actors).toEqual([{ id: 'chef', position: 'left', expression: 'smile', pose: null }])
    expect(one.speaker).toBe('chef')

    const two = stageAt(TINY, { scene: 0, line: 1 })
    expect(two.actors.map((a) => [a.id, a.expression, a.position])).toEqual([
      ['chef', 'surprised', 'left'],
      ['police', 'neutral', 'right'],
    ])

    const three = stageAt(TINY, { scene: 0, line: 2 })
    expect(three.actors.map((a) => a.id)).toEqual(['chef'])
    expect(three.background).toBe('street-evening')
    expect(three.speaker).toBeNull()
  })

  it('skips to the next scene with lines', () => {
    expect(nextScenePos(TINY, { scene: 0, line: 1 })).toEqual({ scene: 2, line: 0 })
    expect(nextScenePos(TINY, { scene: 2, line: 0 })).toBe('end')
  })

  it('logs every line up to now, oldest first', () => {
    expect(historyUpTo(TINY, { scene: 2, line: 0 }).map((e) => [e.speaker, e.text.en])).toEqual([
      ['chef', '1'],
      ['police', '2'],
      [null, '3'],
      ['partner', '4'],
    ])
    expect(historyUpTo(TINY, START)).toHaveLength(1)
  })

  it('round-trips a save and rejects bad ones', () => {
    const p = { scene: 0, line: 2 }
    expect(parseSave(serializeSave('tiny', p), TINY)).toEqual(p)
    expect(parseSave(serializeSave('other', p), TINY)).toBeNull()
    expect(parseSave(serializeSave('tiny', { scene: 1, line: 0 }), TINY)).toBeNull()
    expect(parseSave('{"storyId":"tiny","scene":"0","line":0}', TINY)).toBeNull()
    expect(parseSave('nope', TINY)).toBeNull()
    expect(parseSave(null, TINY)).toBeNull()
  })
})

describe('opening story', () => {
  it('tells the five scenes in order and ends on the title card', () => {
    expect(OPENING.scenes.map((s) => s.id)).toEqual(['dream', 'setback', 'alone', 'cart', 'journey'])
    expect(OPENING.end).toBe('title')
    expect(walk(OPENING)).toHaveLength(lineCount(OPENING))
  })

  it('only asks for characters and expressions that exist', () => {
    for (const sc of OPENING.scenes) {
      for (const c of sc.characters) if (c.expression) expect(CHARACTERS[c.id].expressions, `${sc.id} ${c.id}`).toContain(c.expression)
      sc.dialogues.forEach((_, i) => {
        for (const a of stageAt(OPENING, { scene: OPENING.scenes.indexOf(sc), line: i }).actors)
          expect(CHARACTERS[a.id].expressions, `${sc.id}#${i} ${a.id}`).toContain(a.expression)
      })
    }
  })

  it('has every line and title in Thai and English', () => {
    for (const sc of OPENING.scenes) {
      expect(sc.title.th && sc.title.en, sc.id).toBeTruthy()
      for (const l of sc.dialogues) expect(l.text.th.length && l.text.en.length, l.text.en).toBeTruthy()
    }
  })

  it('stages the beats as written', () => {
    const at = (scene: number, line: number) => stageAt(OPENING, { scene, line })
    // Police arrives, the chef is shocked, then let down.
    expect(at(1, 0).actors.find((a) => a.id === 'police')?.position).toBe('right')
    expect(at(1, 0).actors.find((a) => a.id === 'chef')?.expression).toBe('surprised')
    expect(at(1, 2).actors.find((a) => a.id === 'chef')?.expression).toBe('sad')
    // The partner comes on and the chef makes room.
    expect(at(2, 0).actors.map((a) => [a.id, a.position])).toEqual([
      ['chef', 'left'],
      ['partner', 'right'],
    ])
    expect(at(2, 1).actors.find((a) => a.id === 'chef')?.expression).toBe('crying')
  })
})
