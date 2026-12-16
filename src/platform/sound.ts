import type { Cue } from '../app/feedback'

/**
 * Chiptune sound effects synthesised with WebAudio: no audio files to ship or license,
 * and the square/triangle voices match the pixel art.
 */

export const SOUND_KEY = 'sfi.sound'

/** One voice in a cue: a pitched tone, or a burst of noise (sizzle). */
export interface Note {
  /** Seconds after the cue starts. */
  at: number
  dur: number
  /** Hz; null plays filtered noise instead. */
  freq: number | null
  /** Hz to glide to by the end of the note. */
  to?: number
  wave?: OscillatorType
  /** 0..1 before the master volume. */
  gain: number
  /** Dies away from the start (a ring or a sizzle) instead of holding level. */
  fade?: boolean
}

const A4 = 440
const C5 = 523.25
const D5 = 587.33
const E5 = 659.25
const G5 = 783.99
const B5 = 987.77
const C6 = 1046.5
const E6 = 1318.51
const G6 = 1567.98

/** What each cue sounds like. Short and bright, so a busy shop doesn't turn into noise. */
export const SCORE: Record<Cue, readonly Note[]> = {
  tap: [{ at: 0, dur: 0.04, freq: 880, to: 660, wave: 'square', gain: 0.25 }],
  // A spatula ticking the pan twice, then the sizzle of food hitting hot oil.
  cookStart: [
    { at: 0, dur: 0.09, freq: 1760, wave: 'triangle', gain: 0.4, fade: true },
    { at: 0, dur: 0.05, freq: 2637, wave: 'square', gain: 0.08, fade: true },
    { at: 0.08, dur: 0.09, freq: 1976, wave: 'triangle', gain: 0.35, fade: true },
    { at: 0.06, dur: 0.4, freq: null, gain: 0.22, fade: true },
  ],
  dishReady: [
    { at: 0, dur: 0.07, freq: E6, wave: 'triangle', gain: 0.4 },
    { at: 0.07, dur: 0.12, freq: G6, wave: 'triangle', gain: 0.35 },
  ],
  serve: [
    { at: 0, dur: 0.05, freq: B5, wave: 'square', gain: 0.28 },
    { at: 0.05, dur: 0.16, freq: E6, wave: 'square', gain: 0.28 },
  ],
  buy: [
    { at: 0, dur: 0.06, freq: C5, wave: 'triangle', gain: 0.45 },
    { at: 0.06, dur: 0.06, freq: E5, wave: 'triangle', gain: 0.45 },
    { at: 0.12, dur: 0.12, freq: G5, wave: 'triangle', gain: 0.45 },
  ],
  unlock: [
    { at: 0, dur: 0.07, freq: C5, wave: 'square', gain: 0.22 },
    { at: 0.07, dur: 0.07, freq: E5, wave: 'square', gain: 0.22 },
    { at: 0.14, dur: 0.07, freq: G5, wave: 'square', gain: 0.22 },
    { at: 0.21, dur: 0.22, freq: C6, wave: 'square', gain: 0.22 },
  ],
  prestige: [
    { at: 0, dur: 0.1, freq: G5, wave: 'square', gain: 0.22 },
    { at: 0.1, dur: 0.1, freq: G5, wave: 'square', gain: 0.22 },
    { at: 0.2, dur: 0.1, freq: G5, wave: 'square', gain: 0.22 },
    { at: 0.3, dur: 0.3, freq: C6, wave: 'square', gain: 0.22 },
    { at: 0.3, dur: 0.3, freq: E6, wave: 'triangle', gain: 0.3 },
  ],
  // A shop-door "ding-dong": someone special is here.
  visitor: [
    { at: 0, dur: 0.14, freq: E6, wave: 'triangle', gain: 0.4 },
    { at: 0.16, dur: 0.24, freq: C6, wave: 'triangle', gain: 0.4 },
  ],
  // Quick rising run ending high: a power-up, brighter than the unlock jingle.
  boost: [
    { at: 0, dur: 0.05, freq: G5, wave: 'square', gain: 0.2 },
    { at: 0.05, dur: 0.05, freq: C6, wave: 'square', gain: 0.2 },
    { at: 0.1, dur: 0.05, freq: E6, wave: 'square', gain: 0.2 },
    { at: 0.15, dur: 0.25, freq: G6, to: 2093, wave: 'square', gain: 0.2 },
  ],
  // A soft "pluck" out of the soil, then a bright pop as it lands in the basket.
  harvest: [
    { at: 0, dur: 0.06, freq: null, gain: 0.2 },
    { at: 0, dur: 0.08, freq: 330, to: 660, wave: 'triangle', gain: 0.4 },
    { at: 0.08, dur: 0.12, freq: E6, wave: 'square', gain: 0.22 },
  ],
  // A seed pressed into soil: a dull thump and a tiny rising sprout.
  plant: [
    { at: 0, dur: 0.05, freq: null, gain: 0.15 },
    { at: 0, dur: 0.07, freq: 180, to: 110, wave: 'triangle', gain: 0.45 },
    { at: 0.07, dur: 0.08, freq: 660, to: 990, wave: 'triangle', gain: 0.25 },
  ],
  // Feed poured into a trough: a quick patter of grain.
  feed: [
    { at: 0, dur: 0.04, freq: null, gain: 0.2 },
    { at: 0.06, dur: 0.04, freq: null, gain: 0.16 },
    { at: 0.12, dur: 0.04, freq: null, gain: 0.12 },
    { at: 0, dur: 0.1, freq: 392, to: 523, wave: 'triangle', gain: 0.3 },
  ],
  // A panel sliding up, and back down.
  open: [
    { at: 0, dur: 0.05, freq: G5, wave: 'triangle', gain: 0.3 },
    { at: 0.04, dur: 0.06, freq: C6, wave: 'triangle', gain: 0.3 },
  ],
  close: [
    { at: 0, dur: 0.05, freq: C6, wave: 'triangle', gain: 0.26 },
    { at: 0.04, dur: 0.06, freq: G5, wave: 'triangle', gain: 0.26 },
  ],
  // Coins into the till: two bright clinks and a shimmer.
  coins: [
    { at: 0, dur: 0.05, freq: B5, wave: 'square', gain: 0.22 },
    { at: 0.05, dur: 0.05, freq: E6, wave: 'square', gain: 0.22 },
    { at: 0.1, dur: 0.05, freq: B5, wave: 'square', gain: 0.18 },
    { at: 0.15, dur: 0.2, freq: E6, to: G6, wave: 'triangle', gain: 0.3 },
  ],
  // Not now: a low double buzz.
  deny: [
    { at: 0, dur: 0.07, freq: 196, wave: 'square', gain: 0.2 },
    { at: 0.09, dur: 0.1, freq: 165, wave: 'square', gain: 0.2 },
  ],
  // A boost wearing off: the power-up run, falling.
  boostEnd: [
    { at: 0, dur: 0.07, freq: E5, wave: 'triangle', gain: 0.35 },
    { at: 0.07, dur: 0.07, freq: D5, wave: 'triangle', gain: 0.35 },
    { at: 0.14, dur: 0.2, freq: A4, to: 330, wave: 'triangle', gain: 0.35 },
  ],
}

/** Overall loudness; effects sit under whatever the player is listening to. */
const MASTER = 0.35
/** Attack and release (s), so notes don't click. */
const ATTACK = 0.005
const RELEASE = 0.03

let enabled = true
/** Player's effects level, 0..1. */
let sfxLevel = 1
let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null

export function setSoundEnabled(on: boolean): void {
  enabled = on
}

export function setSfxVolume(v: number): void {
  sfxLevel = Math.min(1, Math.max(0, v))
}

export function soundEnabled(): boolean {
  return enabled
}

/** The running context and master bus, for other voices such as music; null until a tap unlocks audio. */
export function audioGraph(): { ctx: AudioContext; out: AudioNode } | null {
  return ctx && master ? { ctx, out: master } : null
}

/** Stored setting; on unless the player turned it off. */
export const parseSound = (raw: string | null): boolean => raw !== 'off'

/**
 * Browsers (iOS above all) only start audio from a user gesture: call this from the
 * first tap. Later calls resume a context the OS suspended.
 */
export function unlockAudio(): void {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = MASTER
    master.connect(ctx.destination)
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  // iOS also reports 'interrupted', after a call or a full-screen ad.
  if (ctx.state !== 'running') void ctx.resume()
}

/** Pauses audio while the app is hidden, to save battery. */
export function suspendAudio(): void {
  if (ctx?.state === 'running') void ctx.suspend()
}

export function soundSink(cue: Cue): void {
  if (!enabled || !sfxLevel || !ctx || !master || ctx.state !== 'running') return
  const t0 = ctx.currentTime + 0.005
  for (const n of SCORE[cue]) play(ctx, master, n, t0)
}

function play(ac: AudioContext, out: AudioNode, n: Note, t0: number): void {
  const start = t0 + n.at
  const end = start + n.dur
  const env = ac.createGain()
  env.gain.setValueAtTime(0, start)
  const peak = n.gain * sfxLevel
  env.gain.linearRampToValueAtTime(peak, start + ATTACK)
  if (n.fade) {
    env.gain.exponentialRampToValueAtTime(0.001, end)
  } else {
    env.gain.setValueAtTime(peak, Math.max(start + ATTACK, end - RELEASE))
    env.gain.linearRampToValueAtTime(0, end)
  }
  env.connect(out)

  let src: AudioScheduledSourceNode
  if (n.freq === null) {
    const b = ac.createBufferSource()
    b.buffer = noise
    const hp = ac.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 2500
    b.connect(hp).connect(env)
    src = b
  } else {
    const o = ac.createOscillator()
    o.type = n.wave ?? 'square'
    o.frequency.setValueAtTime(n.freq, start)
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, end)
    o.connect(env)
    src = o
  }
  src.start(start)
  src.stop(end + 0.01)
  src.onended = () => env.disconnect()
}
