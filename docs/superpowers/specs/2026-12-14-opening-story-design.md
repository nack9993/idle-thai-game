# Opening story: "A New Beginning"

## Intent
New players went straight from Start to naming the shop with no reason to care about the cart. A ~53 s skippable,
replayable cinematic now tells why the cart exists: the chef's stall is shut down, his partner brings a new cart,
and they start again.

## Decisions (user)
- Art: the supplied pixel illustrations are the backdrops for scenes 1–4 (`src/assets/story/*.webp`), with code
  overlays. Scene 5 plays over the live shop, using the in-game vendor/auntie sprites plus a new `CAT` sprite.
- The story keeps Pad Thai, as the illustrations show. Gameplay still starts with moo-ping.
- Music is a WebAudio chiptune loop (`src/platform/music.ts`), the same way as the sound effects. No audio files.

## Flow
- New game: Home "เริ่ม" → story (`storyOpen='new'`) → START or Skip → shop-name dialog over the live street → tutorial.
- Settings → "เรื่องราว / ดูอีกครั้ง" replays it (`storyOpen='replay'`), then returns to Home.
- Every fresh game plays it. There's no storage key.

## Scenes (`src/app/story.ts`)
| # | Image | Camera | Lines |
|---|---|---|---|
| dream | dream.webp | slow zoom on the chef | storyDream |
| setback | setback.webp (muted) | pans police → chef | storySetback |
| alone | together.webp | holds on the pair and the cat | storyAlone1, storyAlone2 |
| cart | together.webp | pans to reveal the cart | storyCart1, storyCart2 |
| journey | live shop, blurred | — | title card, START YOUR JOURNEY |

- Lines type out one at a time. A tap finishes the typing, the next tap advances, and each line also moves on by
  itself after its `sec`. Escape skips; Enter or Space advances.
- Scenes dip to black when the picture changes. Alone → cart is one continuous pan.
- Music mood: warm (C pentatonic) or soft (A minor). It switches at the next bar.
- Reduced motion turns off the pan, the particles, the typing and the sprite animation.

## Tests
`tests/app/story.test.ts` (order, line walk, i18n, 45–60 s, cover maths), `tests/platform/music.test.ts`,
`tests/art/pixels.test.ts` (cat sprites).
