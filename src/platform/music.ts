import { audioGraph, soundEnabled } from './sound'

/**
 * Background music, synthesised with WebAudio like the sound effects: no audio files to ship
 * or license. Every track shares the same 8-bar form, so switching track (a new scene, a new
 * location, the farm tab) waits for the next bar and never loses the beat.
 */

/** Story moods, the title screen, one tune per location, and the farm. */
export type MusicMood = 'warm' | 'soft' | 'home' | 'soi' | 'talad-nat' | 'tuek-thaew' | 'yaowarat' | 'hang' | 'farm'

/** One note in a bar: MIDI pitch (null rests) and length in eighth notes. */
export type Step = readonly [midi: number | null, eighths: number]

/** Drum hits per eighth: k kick, s snare, h hat, . rest. */
export type DrumBar = string

export interface Phrase {
  bpm: number
  /** Eight bars of melody, eight eighths each. */
  melody: readonly (readonly Step[])[]
  /** Bass root (MIDI) per bar. */
  bass: readonly number[]
  lead: OscillatorType
  /** 0..0.3 */
  leadGain: number
  /** Bass on root and fifth (default), or root only (softer). */
  bassFifth: boolean
  /** One bar of drums, repeated; absent for a drumless tune. */
  drums?: DrumBar
}

export const BAR_EIGHTHS = 8

/** Warm (story): C major pentatonic over C, Am, F, G. */
const WARM: Phrase = {
  bpm: 76,
  lead: 'triangle',
  leadGain: 0.24,
  bassFifth: true,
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

/** Soft (story): A minor pentatonic over Am, F, C, G, Dm, lower and sparser. */
const SOFT: Phrase = {
  bpm: 76,
  lead: 'triangle',
  leadGain: 0.2,
  bassFifth: false,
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

/** Home Alley: an easy, bright C major stroll. */
const SOI: Phrase = {
  bpm: 100,
  lead: 'square',
  leadGain: 0.13,
  bassFifth: true,
  drums: 'k.h.s.h.',
  melody: [
    [[72, 1], [76, 1], [79, 2], [76, 1], [79, 1], [81, 2]],
    [[79, 2], [76, 2], [74, 4]],
    [[72, 1], [74, 1], [76, 2], [79, 2], [76, 2]],
    [[74, 3], [72, 1], [69, 4]],
    [[72, 1], [76, 1], [79, 2], [84, 2], [81, 2]],
    [[79, 2], [81, 1], [79, 1], [76, 4]],
    [[74, 2], [79, 2], [74, 2], [71, 2]],
    [[72, 6], [null, 2]],
  ],
  bass: [48, 45, 41, 43, 48, 45, 43, 48],
}

/** Night Market: busy and festive, G major pentatonic. */
const TALAD_NAT: Phrase = {
  bpm: 112,
  lead: 'square',
  leadGain: 0.12,
  bassFifth: true,
  drums: 'khshkhsh',
  melody: [
    [[79, 1], [81, 1], [83, 1], [86, 1], [83, 2], [81, 2]],
    [[79, 2], [76, 2], [79, 4]],
    [[72, 1], [74, 1], [76, 2], [79, 1], [76, 1], [74, 2]],
    [[74, 2], [69, 2], [74, 2], [null, 2]],
    [[83, 1], [86, 1], [88, 2], [86, 1], [83, 1], [81, 2]],
    [[79, 2], [81, 2], [76, 4]],
    [[74, 1], [76, 1], [79, 1], [81, 1], [83, 2], [81, 2]],
    [[79, 6], [null, 2]],
  ],
  bass: [43, 40, 48, 38, 43, 40, 38, 43],
}

/** Shophouse: mellow, F major, an afternoon in the shade. */
const TUEK_THAEW: Phrase = {
  bpm: 88,
  lead: 'triangle',
  leadGain: 0.22,
  bassFifth: true,
  drums: 'k..hs.h.',
  melody: [
    [[69, 2], [72, 2], [74, 3], [72, 1]],
    [[69, 4], [65, 2], [67, 2]],
    [[65, 2], [69, 2], [72, 4]],
    [[72, 2], [74, 2], [72, 2], [67, 2]],
    [[77, 2], [74, 2], [72, 2], [69, 2]],
    [[72, 3], [69, 1], [65, 4]],
    [[67, 2], [69, 2], [70, 2], [67, 2]],
    [[65, 6], [null, 2]],
  ],
  bass: [41, 38, 46, 48, 41, 38, 43, 41],
}

/** Yaowarat: Chinese pentatonic on D (D E F# A B), lanterns and woks. */
const YAOWARAT: Phrase = {
  bpm: 104,
  lead: 'square',
  leadGain: 0.12,
  bassFifth: true,
  drums: 'k.hhs.h.',
  melody: [
    [[74, 1], [76, 1], [78, 2], [81, 2], [78, 2]],
    [[76, 2], [74, 2], [71, 4]],
    [[71, 1], [74, 1], [76, 2], [74, 1], [71, 1], [69, 2]],
    [[69, 2], [71, 2], [76, 4]],
    [[81, 1], [83, 1], [86, 2], [83, 2], [81, 2]],
    [[78, 2], [81, 2], [83, 4]],
    [[81, 2], [78, 1], [76, 1], [74, 2], [76, 2]],
    [[74, 6], [null, 2]],
  ],
  bass: [38, 47, 43, 45, 38, 47, 45, 38],
}

/** Mall: smooth seventh chords, a little elevator music. */
const HANG: Phrase = {
  bpm: 84,
  lead: 'sine',
  leadGain: 0.26,
  bassFifth: true,
  drums: 'k..hs.h.',
  melody: [
    [[76, 2], [79, 2], [83, 4]],
    [[81, 3], [79, 1], [76, 4]],
    [[77, 2], [81, 2], [84, 2], [81, 2]],
    [[79, 4], [77, 2], [74, 2]],
    [[76, 2], [79, 2], [84, 2], [83, 2]],
    [[81, 2], [76, 2], [72, 4]],
    [[74, 2], [77, 2], [81, 2], [79, 2]],
    [[79, 6], [null, 2]],
  ],
  bass: [48, 45, 50, 43, 48, 45, 50, 43],
}

/** Farm: pastoral, G major pentatonic, barely any drums. */
const FARM: Phrase = {
  bpm: 92,
  lead: 'triangle',
  leadGain: 0.22,
  bassFifth: false,
  drums: 'k...k.h.',
  melody: [
    [[67, 2], [71, 2], [74, 2], [71, 2]],
    [[72, 2], [76, 2], [79, 4]],
    [[74, 1], [76, 1], [74, 2], [71, 2], [67, 2]],
    [[69, 4], [74, 4]],
    [[79, 2], [76, 2], [74, 2], [71, 2]],
    [[72, 2], [76, 2], [79, 2], [76, 2]],
    [[74, 2], [72, 2], [71, 2], [69, 2]],
    [[67, 6], [null, 2]],
  ],
  bass: [43, 48, 43, 38, 43, 48, 38, 43],
}

export const PHRASES: Record<MusicMood, Phrase> = {
  warm: WARM,
  soft: SOFT,
  home: WARM,
  soi: SOI,
  'talad-nat': TALAD_NAT,
  'tuek-thaew': TUEK_THAEW,
  yaowarat: YAOWARAT,
  hang: HANG,
  farm: FARM,
}

export const eighthSec = (m: MusicMood): number => 30 / PHRASES[m].bpm
export const barSec = (m: MusicMood): number => BAR_EIGHTHS * eighthSec(m)

export const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12)

/** A scheduled tone: seconds after the bar starts. */
export interface Tone {
  at: number
  dur: number
  freq: number
  wave: OscillatorType
  gain: number
}

export type DrumKind = 'kick' | 'snare' | 'hat'

/** A drum hit: seconds after the bar starts. */
export interface Hit {
  at: number
  kind: DrumKind
}

const wrap = (bar: number, n: number) => ((bar % n) + n) % n

/**
 * Every tone in bar `bar` of a mood: the lead, and a soft square bass on beats 1 and 3.
 * `quiet` (night time) lowers the lead.
 */
export function barTones(mood: MusicMood, bar: number, quiet = false): Tone[] {
  const p = PHRASES[mood]
  const e = eighthSec(mood)
  const i = wrap(bar, p.melody.length)
  const lead = p.leadGain * (quiet ? 0.7 : 1)
  const out: Tone[] = []
  let at = 0
  for (const [midi, len] of p.melody[i]) {
    if (midi !== null) out.push({ at: at * e, dur: len * e * 0.92, freq: midiHz(midi), wave: quiet ? 'triangle' : p.lead, gain: lead })
    at += len
  }
  const root = p.bass[i]
  out.push({ at: 0, dur: e * 3.6, freq: midiHz(root), wave: 'square', gain: 0.05 })
  out.push({ at: e * 4, dur: e * 3.6, freq: midiHz(p.bassFifth ? root + 7 : root), wave: 'square', gain: 0.04 })
  return out
}

const DRUM: Record<string, DrumKind> = { k: 'kick', s: 'snare', h: 'hat' }

/** Drum hits in one bar; none at night, so the street winds down. */
export function barDrums(mood: MusicMood, quiet = false): Hit[] {
  const p = PHRASES[mood]
  if (!p.drums || quiet) return []
  const e = eighthSec(mood)
  const out: Hit[] = []
  for (let i = 0; i < p.drums.length; i++) {
    const kind = DRUM[p.drums[i]]
    if (kind) out.push({ at: i * e, kind })
  }
  return out
}

/** Bars are queued this far ahead of the audio clock. */
const LOOKAHEAD = 0.4
const VOLUME = 0.6

/** Music is off while developing; `npm run ios:release` turns it on. Sound effects are not affected. */
const MUSIC_ON = import.meta.env.VITE_MUSIC === '1'

/** Player's music level, 0..1, on top of VOLUME. */
let level = 1
let timer: ReturnType<typeof setInterval> | null = null
let bus: GainNode | null = null
let echo: DelayNode | null = null
let mood: MusicMood = 'warm'
let quiet = false
let bar = 0
let nextBarAt = 0
/** What should be playing once audio is unlocked; null for silence. */
let wanted: MusicMood | null = null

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

let noise: AudioBuffer | null = null

function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (noise) return noise
  noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.25), ac.sampleRate)
  const d = noise.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return noise
}

/** A chip drum: a pitch-dropping blip for the kick, filtered noise for snare and hat. */
function drum(ac: AudioContext, out: AudioNode, h: Hit, t0: number): void {
  const start = t0 + h.at
  const env = ac.createGain()
  env.connect(out)
  if (h.kind === 'kick') {
    const end = start + 0.12
    env.gain.setValueAtTime(0.32, start)
    env.gain.exponentialRampToValueAtTime(0.001, end)
    const o = ac.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(140, start)
    o.frequency.exponentialRampToValueAtTime(45, end)
    o.connect(env)
    o.start(start)
    o.stop(end + 0.01)
    o.onended = () => env.disconnect()
    return
  }
  const snare = h.kind === 'snare'
  const end = start + (snare ? 0.1 : 0.035)
  env.gain.setValueAtTime(snare ? 0.12 : 0.05, start)
  env.gain.exponentialRampToValueAtTime(0.001, end)
  const b = ac.createBufferSource()
  b.buffer = noiseBuffer(ac)
  const f = ac.createBiquadFilter()
  f.type = snare ? 'bandpass' : 'highpass'
  f.frequency.value = snare ? 1800 : 7000
  b.connect(f).connect(env)
  b.start(start)
  b.stop(end + 0.01)
  b.onended = () => env.disconnect()
}

function pump(): void {
  const g = audioGraph()
  if (!g || !bus || g.ctx.state !== 'running') return
  const now = g.ctx.currentTime
  // Fell behind (tab was asleep): pick up from now rather than playing a burst.
  if (nextBarAt < now) nextBarAt = now + 0.05
  while (nextBarAt < now + LOOKAHEAD) {
    if (soundEnabled()) {
      for (const t of barTones(mood, bar, quiet)) tone(g.ctx, bus, t, nextBarAt)
      for (const h of barDrums(mood, quiet)) drum(g.ctx, bus, h, nextBarAt)
    }
    if (echo) echo.delayTime.setValueAtTime(eighthSec(mood) * 3, nextBarAt)
    nextBarAt += barSec(mood)
    bar++
  }
}

/** Starts the tune (fading in), or carries on if it is already playing. Call after a tap. */
export function startMusic(m: MusicMood): void {
  mood = m
  wanted = m
  if (!MUSIC_ON) return
  const g = audioGraph()
  if (!g || timer) return
  bus = g.ctx.createGain()
  // A short echo softens the square-wave edges into something closer to a music box.
  echo = g.ctx.createDelay(2)
  echo.delayTime.value = eighthSec(m) * 3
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

/** Switches track from the next bar on; a new track starts from its first bar. */
export function setMusicMood(m: MusicMood): void {
  if (wanted !== null) wanted = m
  if (m === mood) return
  if (PHRASES[m] !== PHRASES[mood]) bar = 0
  mood = m
}

/** Night time: a quieter lead and no drums, from the next bar on. */
export function setMusicQuiet(q: boolean): void {
  quiet = q
}

/**
 * Plays `m`, starting the tune if needed, or fades to silence for null. Safe to call before
 * audio is unlocked: `resumeMusic` picks it up after the first tap.
 */
export function playMusic(m: MusicMood | null): void {
  if (m === null) {
    if (timer) stopMusic()
    wanted = null
    return
  }
  if (timer) setMusicMood(m)
  else startMusic(m)
}

/** Starts whatever `playMusic` asked for, once a tap has unlocked audio. */
export function resumeMusic(): void {
  if (wanted !== null && !timer) startMusic(wanted)
}

/** Fades the tune out over `fadeSec`, then stops scheduling. */
export function stopMusic(fadeSec = 1.2): void {
  wanted = null
  if (timer) clearInterval(timer)
  timer = null
  const g = audioGraph()
  const b = bus
  const longest = barSec(mood)
  bus = null
  echo = null
  if (!g || !b) return
  const now = g.ctx.currentTime
  b.gain.cancelScheduledValues(now)
  b.gain.setValueAtTime(b.gain.value, now)
  b.gain.linearRampToValueAtTime(0, now + fadeSec)
  setTimeout(() => b.disconnect(), (fadeSec + longest + 0.5) * 1000)
}
