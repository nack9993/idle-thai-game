# Plan: redo the university-girl customer at cozy_48

> Written 14 Dec 2026, to pick up on 15 Dec 2026.

## Where things stand

- New customer "uni girl" (Thai university student: white blouse, navy pleated skirt, long brown hair,
  mint clip, cream tote) made with the `nb3-pixel-character-craft` skill at **chibi_32**, `topdown4`,
  4-direction walk (S, E, N; W mirrored from E).
- Already in the game, **not committed** (branch `feat/customer-personality`):
  - `tools/importSheet.ts`: assembled sheet PNG → `src/art/sheets/<id>.ts` (merges JPEG noise into
    a palette, darkest colour becomes outline `k` for the rim light, picks a standing frame per view).
  - `src/art/sheetCustomers.ts`: `SHEET_IDS`, `SHEET_CUSTOMERS`, `sheetFrameIndex`, `sheetSprite`.
  - `src/art/sheets/uniGirl.ts`: generated data.
  - `src/render/customerLook.ts`: `CustomerLook.sheet`, `ARCHETYPE_SHEETS` (student, 1 in 3).
  - `src/render/scene.ts`: `makeCustomer` / `pose` draw from the sheet when `v.sheet` is set.
  - `tests/art/sheetCustomers.test.ts`. All 408 tests pass, `tsc` clean.
- Art workspace: `pixel_chars/uni_girl/` (inputs, raw NB3 output, strips, out). Not committed.

## The problem

At chibi_32 she is ~24px tall; code-drawn customers are a full 32px. In the queue she reads as a
child. Shrinking every other customer to 24px was ruled out (scale 0.75 breaks the pixel grid;
redrawing means all of `characters.ts`, `drawnHeads.ts`, children, visitors and scene offsets).

**Decision:** regenerate her at **cozy_48** (33–39px tall), aiming for the short end (~33px).

## Steps

1. **Workspace:** `pixel_chars/uni_girl_48/{inputs,raw,strips,out}`. Copy
   `<SKILL>/starters/cozy_48/jp_urban_nb3_card.png` and
   `<SKILL>/mannequins/cozy_48/topdown4/cards/ref2_walk_{S,E,N}_2x4.png` into `inputs/`.
   (`<SKILL>` = `~/.claude/skills/nb3-pixel-character-craft`.)
2. **Prompts:** copy `pixel_chars/uni_girl/PROMPTS.md`, then change:
   - proportions → `~2.2-head cozy indie RPG (~33-35 virtual pixel blocks tall, head ~13 blocks wide)`;
     ask for the short end so she matches 32px customers;
   - grid → `140x105` blocks;
   - face budget stays `1x2` dark eyes + 1px coral blush, no sclera/brows/mouth;
   - keep the fixes learned last time: no pink/magenta on her; E view: tote carried **behind** her
     hip so it doesn't cover the torso; N view: tote stays on the same shoulder every frame.
   - Optional: pass the old `pixel_chars/uni_girl/raw/uni_girl_ref1.jpg` as an extra reference so
     the design stays the same.
3. **NB3 (user runs it, Mode B):** ref1 (`1:1`, `1K`) → review → walk S, E, N (`4:3`, `2K`).
   4 calls total. Check S before doing E and N.
4. **Extract + assemble** (needs Pillow + numpy; `uv` is not installed, so make a venv):
   ```bash
   python3 -m venv /tmp/nb3venv && /tmp/nb3venv/bin/pip install -q pillow numpy
   P=/tmp/nb3venv/bin/python; T=~/.claude/skills/nb3-pixel-character-craft/tools
   $P $T/extract_nb3_strip.py --input raw/<char>_S_2x4.jpg --archetype cozy_48 --output strips/<char>_S_2x4.png
   # same for E, N
   $P $T/assemble_sheet.py --perspective topdown4 --archetype cozy_48 --input-dir strips \
     --prefix <char> --output out/<char>_walk.png --emit-meta --lock-head
   ```
   Last time `--lock-head` cut head jitter on the side view from 32% to 10%; compare both again.
5. **Importer:** `tools/importSheet.ts` hard-codes `CELL = 32`. Make it read the cell size from the
   sheet (width / 8) or take it as an argument, then:
   `npx tsx tools/importSheet.ts pixel_chars/uni_girl_48/out/<char>_walk_lockhead.png uniGirl`
   (same id, so it replaces the chibi data; nothing else in the game needs to change).
6. **Check in the game:** temporarily set `ARCHETYPE_SHEETS.student.every` to 1, open the dev
   server, compare her height with other customers in the queue, then set it back to 3.
   Also check the emote (`-32`) and order bubble (`-48`) offsets still sit right over her head.
7. Run `npx vitest run` and `npx tsc --noEmit`.
8. **Commit:** ask first whether `pixel_chars/` (raw AI images, JPEGs) goes in the repo or only the
   final sheet. Code: `tools/importSheet.ts`, `src/art/sheetCustomers.ts`, `src/art/sheets/`,
   `src/render/customerLook.ts`, `src/render/scene.ts`, `tests/art/sheetCustomers.test.ts`.

## Known limits (accepted for now)

- Sheet customers have no mood faces, blinking or fidgets; idle and fidgets show the standing frame.
  The emote bubble over the head still shows mood.
- Later, if wanted: an idle cycle (3 more NB3 calls with `ref2_idle_*` cards).
