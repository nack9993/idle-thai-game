/**
 * The dialogue engine: where we are in a story, and what is on stage there.
 * Pure, no DOM: the stage at any line is computed from the script alone, so Load, the
 * Log and Skip never have to replay anything.
 */
import { CHARACTERS } from '../story/characters'
import type { BackgroundId, CharId, DialogueLine, Position, Story, Text } from '../story/types'

export interface DialoguePos {
  scene: number
  line: number
}

export const START: DialoguePos = { scene: 0, line: 0 }

export interface Actor {
  id: CharId
  position: Position
  expression: string
  pose: string | null
}

export interface Stage {
  background: BackgroundId
  /** On stage, in the order they came on. */
  actors: readonly Actor[]
  speaker: CharId | null
}

export const lineAt = (story: Story, p: DialoguePos): DialogueLine | null =>
  story.scenes[p.scene]?.dialogues[p.line] ?? null

/** The line after `p`, crossing into the next scene; 'end' after the last line. */
export function nextPos(story: Story, p: DialoguePos): DialoguePos | 'end' {
  const sc = story.scenes[p.scene]
  if (!sc) return 'end'
  if (p.line + 1 < sc.dialogues.length) return { scene: p.scene, line: p.line + 1 }
  for (let s = p.scene + 1; s < story.scenes.length; s++) if (story.scenes[s].dialogues.length) return { scene: s, line: 0 }
  return 'end'
}

/** The first line of the next scene, for skipping a single scene; 'end' from the last. */
export function nextScenePos(story: Story, p: DialoguePos): DialoguePos | 'end' {
  for (let s = p.scene + 1; s < story.scenes.length; s++) if (story.scenes[s].dialogues.length) return { scene: s, line: 0 }
  return 'end'
}

export const isValidPos = (story: Story, p: DialoguePos): boolean => lineAt(story, p) !== null

function enter(actors: Actor[], id: CharId, position?: Position, expression?: string): void {
  const def = CHARACTERS[id]
  const i = actors.findIndex((a) => a.id === id)
  const next: Actor = {
    id,
    position: position ?? (i >= 0 ? actors[i].position : def.defaultPosition),
    expression: expression ?? (i >= 0 ? actors[i].expression : def.defaultExpression),
    pose: i >= 0 ? actors[i].pose : null,
  }
  if (i >= 0) actors[i] = next
  else actors.push(next)
}

function update(actors: Actor[], id: CharId, patch: Partial<Actor>): void {
  const i = actors.findIndex((a) => a.id === id)
  if (i >= 0) actors[i] = { ...actors[i], ...patch }
}

/** Applies one line's stage directions: exits, entrances, the speaker's change, then reactions. */
function apply(actors: Actor[], line: DialogueLine): void {
  for (const id of line.exit ?? []) {
    const i = actors.findIndex((a) => a.id === id)
    if (i >= 0) actors.splice(i, 1)
  }
  for (const e of line.enter ?? []) enter(actors, e.id, e.position, e.expression)
  const who = line.speaker
  // A speaker who is not on stage yet steps on when they talk.
  if (who && !actors.some((a) => a.id === who)) enter(actors, who, line.position, line.expression)
  if (who) {
    const patch: Partial<Actor> = {}
    if (line.expression) patch.expression = line.expression
    if (line.position) patch.position = line.position
    if (line.pose) patch.pose = line.pose
    update(actors, who, patch)
  }
  for (const [id, expression] of Object.entries(line.react ?? {}) as [CharId, string][]) update(actors, id, { expression })
}

/** Who is where, with which face, and which backdrop, while line `p` is up. */
export function stageAt(story: Story, p: DialoguePos): Stage {
  const sc = story.scenes[p.scene]
  const actors: Actor[] = []
  for (const c of sc.characters) enter(actors, c.id, c.position, c.expression)
  let background = sc.background
  for (let i = 0; i <= p.line && i < sc.dialogues.length; i++) {
    const line = sc.dialogues[i]
    if (line.background) background = line.background
    apply(actors, line)
  }
  return { background, actors, speaker: sc.dialogues[p.line]?.speaker ?? null }
}

export interface LogEntry {
  pos: DialoguePos
  speaker: CharId | null
  text: Text
}

/** Every line shown so far, `p` included, oldest first. */
export function historyUpTo(story: Story, p: DialoguePos): LogEntry[] {
  const out: LogEntry[] = []
  for (let s = 0; s <= p.scene && s < story.scenes.length; s++) {
    const lines = story.scenes[s].dialogues
    const last = s === p.scene ? Math.min(p.line, lines.length - 1) : lines.length - 1
    for (let l = 0; l <= last; l++) out.push({ pos: { scene: s, line: l }, speaker: lines[l].speaker, text: lines[l].text })
  }
  return out
}

/** Lines in the whole story. */
export const lineCount = (story: Story): number => story.scenes.reduce((n, s) => n + s.dialogues.length, 0)

/* ---------- Save / Load ---------- */

export const STORY_SAVE_KEY = 'sfi.storySave'

export interface StorySave {
  storyId: string
  scene: number
  line: number
}

export const serializeSave = (storyId: string, p: DialoguePos): string => JSON.stringify({ storyId, scene: p.scene, line: p.line })

/** A stored place in `story`, or null if it is missing, broken, for another story, or past the script. */
export function parseSave(raw: string | null, story: Story): DialoguePos | null {
  if (!raw) return null
  let x: unknown
  try {
    x = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof x !== 'object' || x === null) return null
  const { storyId, scene, line } = x as Partial<StorySave>
  if (storyId !== story.id || !Number.isInteger(scene) || !Number.isInteger(line)) return null
  const p = { scene: scene!, line: line! }
  return isValidPos(story, p) ? p : null
}

/* ---------- Text ---------- */

/** Splits a line into what a reader sees as letters, so Thai vowels and tone marks type with their consonant. */
export function letters(s: string): string[] {
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
  return Seg ? Array.from(new Seg(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment) : Array.from(s)
}
