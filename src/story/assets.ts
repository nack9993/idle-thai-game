/**
 * Art for dialogue scenes, found by file name so new files need no code:
 *   src/assets/storytelling/characters/<char>/<expression>.webp|png
 *   src/assets/storytelling/backgrounds/<background>.webp|png
 * A background that has not been drawn yet falls back to an old story illustration, blurred,
 * because those have people painted in.
 */
import dreamUrl from '../assets/story/dream.webp'
import setbackUrl from '../assets/story/setback.webp'
import togetherUrl from '../assets/story/together.webp'
import { CHARACTERS } from './characters'
import type { BackgroundId, CharId } from './types'

const charFiles = import.meta.glob<string>('../assets/storytelling/characters/*/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
})
const bgFiles = import.meta.glob<string>('../assets/storytelling/backgrounds/*.{webp,png}', {
  eager: true,
  query: '?url',
  import: 'default',
})

const stem = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.\w+$/, '')

const SPRITES = new Map<string, string>()
for (const [path, url] of Object.entries(charFiles)) {
  const parts = path.split('/')
  SPRITES.set(`${parts.at(-2)}/${stem(path)}`, url)
}
const BACKGROUNDS = new Map<string, string>(Object.entries(bgFiles).map(([p, url]) => [stem(p), url]))

const FALLBACK_BG: Record<BackgroundId, string> = {
  'street-day': dreamUrl,
  'street-evening': setbackUrl,
  'street-closed': togetherUrl,
  'new-cart': togetherUrl,
}

/** The image for a character's expression; the default expression if that one isn't drawn; null if none is. */
export function spriteUrl(id: CharId, expression: string): string | null {
  return SPRITES.get(`${id}/${expression}`) ?? SPRITES.get(`${id}/${CHARACTERS[id].defaultExpression}`) ?? null
}

export function backgroundArt(id: BackgroundId): { url: string; fallback: boolean } {
  const url = BACKGROUNDS.get(id)
  return url ? { url, fallback: false } : { url: FALLBACK_BG[id], fallback: true }
}

/** Every image a story might show, to warm the cache before it starts. */
export const allStoryArt = (): string[] => [...SPRITES.values(), ...BACKGROUNDS.values(), ...new Set(Object.values(FALLBACK_BG))]
