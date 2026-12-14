# Brief: improve the character art for "Rim tang"

Rim tang is a Thai street food idle game in a warm, cozy 16-bit pixel-art style.
The characters are not image files. They are drawn by TypeScript code. Your job is to improve
how they look by editing that code, without breaking the game that uses it.

## Files in this folder

| File | What it is |
|---|---|
| `src/art/characters.ts` | **The file to edit.** Every character: customers, the vendor and auntie, children. |
| `src/art/pixels.ts` | The colour palette `PAL` (one letter = one colour) and the `Sprite` type. |
| `tests/art/characters.test.ts` | Tests the game relies on. They must still pass after your changes. |
| `preview/vendor_preview_5x.png` | Current vendor (top 6 rows) and auntie (bottom 6 rows), 5× zoom, counter line drawn. |
| `preview/vendor.png` | Vendor sheet at 1×: 4 columns (frames) × 12 rows. |
| `preview/customer_*.png`, `preview/child_tuft.png` | Customer and child sheets at 1×. |

`pixels.ts` has one import, `import type { DishId } from '../core/types'`, for a file that isn't
in this folder. It is a type only. Leave the line as it is.

## How the art works

- A sprite is `{ w, h, rows: string[] }`. Each character in a row is a palette key from `PAL`.
  `.` is transparent.
- Body parts are drawn with masks (`ellipse`, `box`, `tri`) and `fill()`, which shades the
  bottom-right edge and highlights the top-left: the light comes from the top-left.
- `part()` draws one piece and outlines it in ink (`k`), one pixel wide.
- Faces are small stamped patches (`FACES`) at fixed spots: eyes at x 8 and 14, row 9;
  mouth at x 10, row 13. Each head must leave skin there.
- Every `*Frame()` function caches its result. The same spec must always give the same sprite.

## Hard rules: the game breaks if you change these

1. **Sizes stay the same.** Vendor and auntie: 24×26. Customer: 24×32. Child: 16×21.
2. **Every export keeps its name and signature**: `vendorFrame`, `customerFrame`,
   `childFrame`, `wokFrame`, `frameCount`, `childFrameCount`, `jumpRows`, `fidgetSec`,
   `VENDOR_COUNTER_ROW`, `WOK_X`, `WOK_CX`, `AUNTIE_SWAP`, `CUSTOMER_OUTFITS`, `CHILD_OUTFITS`,
   `VISITOR_OUTFITS`, `VISITOR_PROPS`, `EMOTES`, `EMOTE_BUBBLE`, and the type and constant lists
   (`VIEWS`, `ANIMS`, `MOODS`, `HAIRS`, `GEARS`, `VENDOR_ANIMS`, and the rest). Don't add or
   remove animations, moods, hairstyles or frames.
3. **Use only colours from `PAL`.** A new colour needs a new single-letter key in `PAL` in
   `pixels.ts`. Don't change existing keys: the HUD and the scene use them too.
4. **The vendor and auntie stand behind a counter.** Only rows 0–23 of their sprite show.
   Anything that should read (hands, plate, apron) has to sit above row 24.
5. **The cook animation lines up with a separate wok sprite.** The vendor's right hand has to
   stay on the wok handle at column `WOK_X + 1` in every cook frame. A test checks this.
6. **Customer outfits are palette swaps.** `CUSTOMER_OUTFITS` and `CHILD_OUTFITS` recolour
   these keys:
   - `h H`: hair, shade
   - `x X`: shirt, shade
   - `v V`: trousers, shade
   - `s S`: skin, shade
   - `u U`: bag, shade
   - `j z d`: derived from them automatically (hair highlight, shirt highlight, deep skin shade)

   Keep each key for what it means, or the outfits stop working. For the auntie, `AUNTIE_SWAP`
   turns the shirt keys `x X z` pink.
7. **No anti-aliasing, no half-tones, no stray single pixels.** Keep the clean one-pixel ink
   outline.

## Art direction

- Cute chibi proportions, a 16-bit look, warm colours.
- Each character should be recognisable by silhouette alone, not only by colour.
- Expressions must read at 1× (the game shows the sprites very small).
- **Vendor:** young Thai street food vendor. Messy dark brown hair, white headband tied on one
  side, small teal hair clip, cream shirt, red apron. Energetic.
- **Auntie:** middle-aged Thai auntie. Hair in a bun with a flower, pink floral blouse,
  green apron. Warm and cheerful. She must look clearly different from the vendor.
- Customers and children: more varied silhouettes, so they don't differ only by colour.

## Check your work

Copy the edited files back into the project, then run:

```sh
npm test              # all tests must pass
npx tsc --noEmit      # no type errors
npm run dev           # then open /sprites.html to see every frame animate
```

Return the full `src/art/characters.ts`, and `src/art/pixels.ts` if you changed it. Add a short
list of what you changed and why.
