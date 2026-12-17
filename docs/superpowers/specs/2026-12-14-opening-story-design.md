# Opening story: visual-novel dialogue

## Intent
New players went straight from Start to naming the shop with no reason to care about the cart. The opening is now a
short, skippable, replayable visual-novel scene: the chef's stall is shut down, his partner brings a new cart, and
they start again. The same system plays any future conversation, NPC event or tutorial beat.

## Decisions (user)
- Characters appear only as a bust portrait inside the dialogue box (no large figures on stage), one image per
  expression, cut from emotion sheets with `npm run slice -- <char>` (`tools/sliceSheet.ts`, sheets and layouts in
  `art-src/storytelling/`; a sheet with a transparent background sets `alphaMin` in its layout). Chef: 18 expressions.
  Partner and police sheets are still to come; until then their lines show the nameplate without a portrait.
- Backgrounds are empty scenes (no people) in `src/assets/storytelling/backgrounds/<id>.webp`. Until they exist the old
  illustrations stand in, blurred and darkened.
- The VN replaced the old narrated cinematic. Music is still the WebAudio chiptune (`src/platform/music.ts`).

## Flow
- New game: Home "เริ่ม" → story (`storyOpen='new'`) → title card START, or Skip → shop-name dialog → tutorial.
- The shop stands still (no customers, clock or visitors) until the name is confirmed; the first customer then walks up at once (`shopHeld` in `src/ui/store.ts`).
- Settings → "เรื่องราว / ดูอีกครั้ง" replays it (`storyOpen='replay'`), then returns to Home.

## Structure
| Part | File |
|---|---|
| Script shapes (`DialogueLine`, `DialogueScene`, `Story`) | `src/story/types.ts` |
| Character registry (names, expressions) | `src/story/characters.ts` |
| Opening script (5 scenes, th + en) | `src/story/opening.ts` |
| Art lookup by file name, fallbacks | `src/story/assets.ts` |
| Engine: `stageAt`, `nextPos`, history, save parse | `src/app/dialogue.ts` |
| Reader prefs (text speed, auto delay, volumes) | `src/app/vnPrefs.ts`, `src/ui/vn/prefs.ts` |
| UI: player, backdrop, box with portrait, controls, panels | `src/ui/vn/*` |

A line can set the speaker's `expression`, `position`, `pose`, `animation` (hop, shake, droop, played on the portrait), `sfx`, `background`,
`enter`/`exit` other characters, `react` (other characters' expressions) and `pauseSec`. The stage at any line is
computed from the script, so Load and the Log never replay.

## Reading
- Tap: ends the pause, then finishes the typing, then advances. Enter/Space the same; Escape asks to skip.
- Log, Auto, Skip (confirm), Save/Load (one slot, `sfi.storySave`), Prefs (`sfi.vnPrefs`).
- A backdrop change dips to black. Reduced motion turns off typing and portrait motion.

## Adding a scene
Write a `Story` like `src/story/opening.ts` and mount `<StoryPlayer story={…} leaving={…} onDone={…} />`.
New expressions: add the cell to the layout JSON, run the slicer, list the name in the character registry.

## Tests
`tests/app/dialogue.test.ts` (engine, opening order, expressions exist, every line in th + en), `tests/app/vnPrefs.test.ts`.
