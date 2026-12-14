import { audioGraph, soundEnabled } from './sound'

/**
 * The opening story's background tune: a slow chiptune lullaby synthesised with WebAudio,
 * like the sound effects. Two moods share the same 8-bar form, so a scene change can
 * switch mood at the next bar without losing the beat.
 */

export type MusicMood = 'warm' | 'soft'

/** One note in a bar: MIDI pitch (null rests) and length in eighth notes. */
export type Step = readonly [midi: number | null, eighths: number]

export interface Phrase {
  /** Eight bars of melody, eight eighths each. */
  melody: readonly (readonly Step[])[]
  /** Bass root (MIDI) per bar. */
  bass: readonly number[]
}

export const BPM = 76
export const EIGHTH_SEC = 30 / BPM
export const BAR_EIGHTHS = 8

/** Warm: C major pentatonic over C, Am, F, G. */
const WARM: Phrase = {
  melody: [
    [[76, 2], [79, 2], [81, 2], [79, 2]],
    [[76, 3], [74, 1], [72, 4]],
    [[72, 2], [74, 2], [76, 2], [79, 2]],
    [[74, 6], [null, 2]],
    [[76, 2], [79, 2], [84, 2], [81, 2]],
    [[79, 3], [76, 1], [74, 2], [72, 2]],
    [[74, 2], [76, 2], [79, 2], [76, 2]],
    [[72, 6], [null, 2]],
  ],
  bass: [48, 45, 41, 43, 48, 45, 41, 48],
}

/** Soft: A minor pentatonic over Am, F, C, G, Dm, lower and sparser. */
const SOFT: Phrase = {
  melody: [
    [[69, 4], [72, 2], [76, 2]],
    [[74, 4], [72, 4]],
    [[76, 2], [79, 2], [76, 2], [74, 2]],
    [[74, 6], [null, 2]],
    [[72, 2], [74, 2], [76, 4]],
    [[79, 2], [76, 2], [74, 4]],
    [[72, 2], [69, 2], [72, 2], [74, 2]],
    [[69, 6], [null, 2]],
  ],
  bass: [45, 41, 48, 43, 45, 41, 50, 45],
}

export const PHRASES: Record<MusicMood, Phrase> = { warm: WARM, soft: SOFT }

export const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12)

/** A scheduled tone: seconds after the bar starts. */
export interface Tone {
  at: number
  dur: number
  freq: number
  wave: OscillatorType
  gain: number
}

/** Every tone in bar `bar` of a mood: melody on a triangle, a soft square bass on beats 1 and 3. */
export function barTones(mood: MusicMood, bar: number): Tone[] {
  const p = PHRASES[mood]
  const i = ((bar % p.melody.length) + p.melody.length) % p.melody.length
  const out: Tone[] = []
  let at = 0
  for (const [midi, len] of p.melody[i]) {
    if (midi !== null) out.push({ at: at * EIGHTH_SEC, dur: len * EIGHTH_SEC * 0.92, freq: midiHz(midi), wave: 'triangle', gain: mood === 'soft' ? 0.2 : 0.24 })
    at += len
  }
  const root = p.bass[i]
  const fifth = root + 7
  out.push({ at: 0, dur: EIGHTH_SEC * 3.6, freq: midiHz(root), wave: 'square', gain: 0.05 })
  out.push({ at: EIGHTH_SEC * 4, dur: EIGHTH_SEC * 3.6, freq: midiHz(mood === 'soft' ? root : fifth), wave: 'square', gain: 0.04 })
  return out
}

const BAR_SEC = BAR_EIGHTHS * EIGHTH_SEC
/** Bars are queued this far ahead of the audio clock. */
const LOOKAHEAD = 0.4
const VOLUME = 0.6

/** Player's music level, 0..1, on top of VOLUME. */
let level = 1
let timer: ReturnType<typeof setInterval> | null = null
let bus: GainNode | null = null
let mood: MusicMood = 'warm'
let bar = 0
let nextBarAt = 0

function tone(ac: AudioContext, out: AudioNode, t: Tone, t0: number): void {
  const start = t0 + t.at
  const end = start + t.dur
  const env = ac.createGain()
  env.gain.setValueAtTime(0, start)
  env.gain.linearRampToValueAtTime(t.gain, start + 0.02)
  env.gain.setValueAtTime(t.gain, Math.max(start + 0.02, end - 0.12))
  env.gain.linearRampToValueAtTime(0, end)
  env.connect(out)
  const o = ac.createOscillator()
  o.type = t.wave
  o.frequency.setValueAtTime(t.freq, start)
  o.connect(env)
  o.start(start)
  o.stop(end + 0.02)
  o.onended = () => env.disconnect()
}

function pump(): void {
  const g = audioGraph()
  if (!g || !bus || g.ctx.state !== 'running') return
  const now = g.ctx.currentTime
  // Fell behind (tab was asleep): pick up from now rather than playing a burst.
  if (nextBarAt < now) nextBarAt = now + 0.05
  while (nextBarAt < now + LOOKAHEAD) {
    if (soundEnabled()) for (const t of barTones(mood, bar)) tone(g.ctx, bus, t, nextBarAt)
    nextBarAt += BAR_SEC
    bar++
  }
}

/** Starts the tune (fading in), or carries on if it is already playing. Call after a tap. */
export function startMusic(m: MusicMood): void {
  mood = m
  const g = audioGraph()
  if (!g || timer) return
  bus = g.ctx.createGain()
  // A short echo softens the square-wave edges into something closer to a music box.
  const echo = g.ctx.createDelay(1)
  echo.delayTime.value = EIGHTH_SEC * 3
  const fb = g.ctx.createGain()
  fb.gain.value = 0.28
  bus.connect(g.out)
  bus.connect(echo).connect(fb).connect(echo)
  fb.connect(g.out)
  const now = g.ctx.currentTime
  bus.gain.setValueAtTime(0, now)
  bus.gain.linearRampToValueAtTime(VOLUME * level, now + 1.5)
  bar = 0
  nextBarAt = now + 0.1
  pump()
  timer = setInterval(pump, 100)
}

/** Sets the player's music level (0..1); a playing tune follows within a moment. */
export function setMusicVolume(v: number): void {
  level = Math.min(1, Math.max(0, v))
  const g = audioGraph()
  if (!g || !bus) return
  const now = g.ctx.currentTime
  bus.gain.cancelScheduledValues(now)
  bus.gain.setValueAtTime(bus.gain.value, now)
  bus.gain.linearRampToValueAtTime(VOLUME * level, now + 0.15)
}

/** Switches mood from the next bar on. */
export function setMusicMood(m: MusicMood): void {
  mood = m
}

/** Fades the tune out over `fadeSec`, then stops scheduling. */
export function stopMusic(fadeSec = 1.2): void {
  if (timer) clearInterval(timer)
  timer = null
  const g = audioGraph()
  const b = bus
  bus = null
  if (!g || !b) return
  const now = g.ctx.currentTime
  b.gain.cancelScheduledValues(now)
  b.gain.setValueAtTime(b.gain.value, now)
  b.gain.linearRampToValueAtTime(0, now + fadeSec)
  setTimeout(() => b.disconnect(), (fadeSec + BAR_SEC + 0.5) * 1000)
}
