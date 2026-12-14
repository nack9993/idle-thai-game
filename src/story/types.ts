/**
 * Data shapes for visual-novel dialogue. Scenes are plain data: the engine (src/app/dialogue.ts)
 * folds them into what is on stage, and the UI (src/ui/vn) only draws that.
 */
import type { Cue } from '../app/feedback'

/** Every line is written in both languages, next to each other, so a scene reads as one script. */
export interface Text {
  th: string
  en: string
}

export type CharId = 'chef' | 'partner' | 'police'
export type Position = 'left' | 'center' | 'right'
export type BackgroundId = 'street-day' | 'street-evening' | 'street-closed' | 'new-cart'
/** One-shot motion played on the speaker (or the named character) as the line appears. */
export type Animation = 'shake' | 'hop' | 'droop'
export type MusicMoodId = 'warm' | 'soft'

/** A character stepping on stage. Expression and position default from the character registry. */
export interface Entrance {
  id: CharId
  position?: Position
  expression?: string
}

export interface DialogueLine {
  /** Null is the narrator: no nameplate, no portrait. */
  speaker: CharId | null
  text: Text
  /** The speaker's new expression, kept until changed. */
  expression?: string
  pose?: string
  /** Moves the speaker. */
  position?: Position
  /** Switches the backdrop before the line (with a dip to black). */
  background?: BackgroundId
  animation?: Animation
  sfx?: Cue
  /** Characters that come on before the line shows. */
  enter?: readonly Entrance[]
  /** Characters that leave before the line shows. */
  exit?: readonly CharId[]
  /** Expression changes for characters other than the speaker (reactions). */
  react?: Partial<Record<CharId, string>>
  /** Seconds of quiet before the line starts typing. */
  pauseSec?: number
}

export interface DialogueScene {
  id: string
  title: Text
  background: BackgroundId
  /** On stage when the scene opens, at their default position and expression unless given. */
  characters: readonly Entrance[]
  dialogues: readonly DialogueLine[]
  mood?: MusicMoodId
  /** Desaturated backdrop for the sad beats. */
  muted?: boolean
}

export interface Story {
  id: string
  scenes: readonly DialogueScene[]
  /** What plays after the last line: the game's title card, or nothing. */
  end?: 'title'
}
