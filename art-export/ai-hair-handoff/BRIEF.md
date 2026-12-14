# Brief: redesign the hairstyles only, in "Rim tang"

Rim tang is a Thai street food idle game in a warm, cozy 16-bit pixel-art style. The characters
are drawn by TypeScript code, not image files. **Change the hair only.** Faces, bodies, poses,
clothes and animations stay exactly as they are.

## Files

| File | What it is |
|---|---|
| `src/art/characters.ts` | The only file to edit. |
| `src/art/pixels.ts` | The palette `PAL`: one letter = one colour. Read only, unless you add a colour. |
| `tests/art/characters.test.ts` | Tests that must still pass. |
| `preview/customer_hairs_6x.png` | Current customer hairstyles, one per row: bowl, short, long, ponytail, cap. Columns: front, side, back, back while walking. |
| `preview/vendor_auntie_heads_12x.png` | The vendor and the auntie, zoomed. |
| `preview/child_*.png` | The child sheets at 1×. |

## Where the hair is in `characters.ts`

| What | Code |
|---|---|
| Customer hairstyles | `HAIR_STYLES`, one entry per `Hair` (`bowl`, `short`, `long`, `ponytail`, `cap`) |
| Helpers they use | `bangs()`, `ellipse()`, `box()`, `both()`, `any()`, `above()`, `ears()`, `cap()`, `hairShine()` |
| How a head is built from a style | `headFront()`, `headBack()`, `headSide()` |
| Vendor's hair and headband | `VENDOR_HEAD`, `HEADBAND_KNOT` |
| Auntie's bun and flower | `AUNTIE_HEAD` |
| Child hair (`tuft`, `pigtails`) | `childHead()` |

### How a customer hairstyle works (`HairStyle`)

- `mask.front`, `mask.back`, `mask.side`: where the hair is in each view. A mask is a function
  `(x, y) => boolean` on the 24×18 head grid. The side view faces left; the right view is
  mirrored from it automatically.
- `bangFront`, `bangSide`: the fringe. `bangs(x0, [y, y, ...])` gives, for each column starting at
  `x0`, the row where the face starts to show. `COVER` means hair covers that whole column.
- `nape`: skin shows at the back of the neck in the back view.
- `ear`: an ear is drawn over the hair in the side view.
- `decorate(g, view)`: extra pixels after the hair and face, such as a parting, a hair tie, a cap
  or ears.
- `fill()` shades automatically: base `h`, shade `H` on the bottom-right edge. `hairShine()` adds the
  highlight `j`. `part()` / `outline()` add the one-pixel ink outline `k`.

## Hard rules

1. **The head grid is 24×18** (`HEAD_H`). Hair must not reach row 0. Leave one row free for the
   outline, because hair bobs up a row while walking.
2. **Leave the face clear.** Eyes are at x 8–9 and 14–15, rows 9–11. The mouth is at x 10–13,
   rows 13–14. Blush is at row 12, x 6–7 and 16–17. A fringe must stop above row 9 in the eye
   columns.
3. **Customer hair uses only `h H j`.** Outfits recolour these keys, so each customer gets their
   own hair colour. The walk animation also moves only `h H j` pixels to make the hair bounce
   (`trailHair`, `HAIR_PX`). Caps use `q Q`. Small accents such as the red hair tie may use
   other `PAL` keys.
4. **Keep the five `Hair` names.** Don't rename or remove any of them. Other game files choose
   hairstyles by these names. Don't add new ones: that needs files that aren't in this folder.
5. **Vendor:** keep the white headband (`w`/`p`) and its knot, and the teal clip (`n`/`N`). The
   vendor's hair uses `a A l`.
   **Auntie:** keep the bun, the flower (it must contain `r` in the top 5 rows) and the earrings.
6. **Don't change exported names, sprite sizes, poses or the faces.**
7. **Pixel art rules:** no anti-aliasing, no stray single pixels, a clean one-pixel outline,
   light from the top-left.

## Goal

<!-- Write what you want here, e.g.:
- Each hairstyle should be recognisable by silhouette alone, from the back view too
  (customers in the queue are mostly seen from behind).
- `short`: a neat side part instead of a crew cut.
- `long`: more volume and a slight wave at the ends.
-->

## Check your work

Copy `characters.ts` back into the project, then run:

```sh
npm test
npx tsc --noEmit
npm run dev   # open /sprites.html and look at every hairstyle in all four views while walking
```

Return the full `src/art/characters.ts` and a short list of which hairstyles you changed and how.
