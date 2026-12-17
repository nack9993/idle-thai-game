# Tutorial / onboarding

## Intent
New players get one line of text (`tapHint`, `src/ui/Hud.tsx:163`) and must find the shop, staff and unlock flow
alone. Guide them through the first few minutes: the core loop, then the first upgrade, chef and new dish, so the
idle loop clicks before they're left on their own.

## Decisions (user)
- Style: a pixel pointing hand plus a short speech bubble. It never blocks play; the next step appears once the
  current one is done.
- Scope: core loop + first hire. One later hint when the first move (prestige) becomes affordable.

## Steps
Ordered by price, so each one is reachable right after the last (Lv 2 moo-ping ฿5, chef ฿25, som-tam ฿120).

| # | id | Shows when | Points at | Bubble (th) | Done when |
|---|---|---|---|---|---|
| 1 | `cook` | always | moo-ping slot on the cart | แตะหมูปิ้งเพื่อปิ้งให้ลูกค้า | moo-ping cooking, ready, or anything earned |
| 2 | `serve` | dish ready | moo-ping slot | สุกแล้ว! แตะอีกครั้งเพื่อเสิร์ฟ | `lifetimeEarned > 0` |
| 3 | `level` | cash ≥ Lv 2 cost | Shop tab, then the moo-ping buy button | อัปเลเวลหมูปิ้ง ได้เงินต่อไม้มากขึ้น | moo-ping level ≥ 2 |
| 4 | `chef` | cash ≥ chef cost | Staff tab, then hire-chef (moo-ping) | จ้างแม่ครัว ปิ้งให้เองอัตโนมัติ | moo-ping `hasChef` |
| 5 | `unlock` | cash ≥ ฿120 | som-tam slot, then the unlock button | เปิดเมนูใหม่ ลูกค้ามาเพิ่ม | som-tam level ≥ 1 |
| — | `move` (one-off) | first time `canPrestige` | Move button | ย้ายทำเลได้แล้ว! ไปดูแผนที่ | map opened |

- While waiting between steps (cooking, or saving up), the bubble shows the goal without the hand,
  e.g. "เก็บอีก ฿18 เพื่อจ้างแม่ครัว", where the old `.hint` sits.
- Done steps are skipped on load, so a step finished early (e.g. levelled up before being told) never shows.
- A small "ข้าม" (skip) on the bubble ends the tutorial.
- Dish names come from `dishFor(locationIndex, id)`, not hard-coded, in case a later location ever runs it.

### Farm steps (added 2026-12-17)
The hand also works on the farm screen. From the shop, each of these points at the Farm tab instead.

| When | id | Points at (on the farm) | Done when |
|---|---|---|---|
| after `level` | `farm` | first empty pen that can be fed | any pen is running |
| after `farm` | `pantry` | not on the farm: the Pantry tab, then the pork count with a note on the market fee | the pantry was opened and left (button, X or another tab) |
| after `unlock` | `sow` | first empty plot; a growable seed first if the selected one is locked | a plot is sown, or the pantry holds a plant |
| after `sow` | `harvest` | first ripe plot; a countdown with no hand while it grows | the pantry holds a plant |

- `pantry` is ended by the UI, because looking at the pantry changes no `GameState`; closing the app mid-step shows it again.
- Feeding comes before `chef`, so the pigs grow while the player saves up. Sowing stays after `unlock`: no plant can
  be grown until som-tam uses it.
- On the farm, `chef` (and `unlock` once affordable) points at the Farm tab to lead back to the shop (`leavesFarm`).
- With nothing sown at `harvest` (e.g. after a move), `sow` shows again.
- `sfi.tutorial` now stores the step id or `done`. Older values were an index: 0-2 still work, 3-5
  (chef, unlock, farm) resume at `farm`, 6 and up mean done.

## Approach
- **Logic** `src/app/tutorial.ts`, pure: `STEPS` with `ready(s)`, `done(s)`, `target(s, ui)` and text keys;
  `currentStep(progress, s)` returns the step to show (or a waiting goal, or none). All conditions read
  `GameState` only, so no event plumbing.
- **Progress** stored outside the save under `sfi.tutorial` (`'done'` or the last finished step id), the same way
  as `sfi.lang` / `sfi.haptics`. Save format and version are untouched. An existing save with no key (players
  from before this feature) counts as done; only a new game starts it. "New game" on Home restarts it.
- **Targets** are either a cart slot or a HUD element:
  - Cart: `ShopScene.stationScreenRect(id)` (new) returns the slot's CSS-pixel rect from `cartX/cartY`, `slotX`,
    `SLOT` and `px`; main registers it in `store.ts` for the UI.
  - HUD: `data-tut="…"` attributes on the Shop/Staff tabs, the moo-ping buy row, the chef hire row, the unlock
    button and the Move button; looked up with `querySelector`.
  - `target()` returns candidates in order (e.g. buy button, else Shop tab); the first that exists wins.
- **UI** `src/ui/Tutorial.tsx`, mounted in `HudBody`: the hand (new `HAND` sprite in `src/art/pixels.ts`,
  drawn with `PixelIcon`) bobs beside the target, the bubble sits above or below it so it stays on screen.
  Re-measures on `version` bumps and resize. `pointer-events: none` except the skip link.
  Bob stops under `prefers-reduced-motion`. The old `tapHint` line is removed.
- **Feel**: finishing a step emits the `unlock` cue (haptic success) through `feedback`.
- **Dev**: DevPanel gets "reset tutorial".
- i18n: th/en text for every bubble, goal line and "skip".

## Tests
- `tests/app/tutorial.test.ts`: step order on a fresh state; each `done` advances; steps finished early are
  skipped; waiting goal amounts; old saves count as done; `move` fires once.

## Verification
- `npm test`, `npm run build`.
- Browser: "New game" on Home, play steps 1–5; the hand lands on the right slot/button at phone and desktop
  sizes, during the panel open animation too; skip works and persists over reload.
- Existing save: no tutorial shows.
