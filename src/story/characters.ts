/** Who can appear in a dialogue scene, and how they are drawn by default. */
import type { CharId, Position, Text } from './types'

export interface CharacterDef {
  id: CharId
  name: Text
  defaultPosition: Position
  defaultExpression: string
  /** Every expression a script may ask for; art for each comes from src/story/assets.ts. */
  expressions: readonly string[]
}

export const CHARACTERS: Record<CharId, CharacterDef> = {
  chef: {
    id: 'chef',
    name: { th: 'เสก', en: 'Sek' },
    defaultPosition: 'left',
    defaultExpression: 'neutral',
    expressions: [
      'neutral',
      'smile',
      'laugh',
      'excited',
      'proud',
      'confident',
      'surprised',
      'curious',
      'thinking',
      'worried',
      'sad',
      'crying',
      'angry',
      'annoyed',
      'tired',
      'sleepy',
      'exasperated',
      'embarrassed',
    ],
  },
  partner: {
    id: 'partner',
    name: { th: 'ราตรี', en: 'Ratree' },
    defaultPosition: 'right',
    defaultExpression: 'neutral',
    expressions: ['neutral', 'smile', 'laugh', 'excited', 'caring', 'worried', 'sad', 'surprised', 'confident'],
  },
  police: {
    id: 'police',
    name: { th: 'ตำรวจ', en: 'Officer' },
    defaultPosition: 'right',
    defaultExpression: 'neutral',
    expressions: ['neutral', 'stern', 'sorry'],
  },
}

export const CHAR_IDS = Object.keys(CHARACTERS) as CharId[]
