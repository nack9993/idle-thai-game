# Random Events (Visitor Boosts) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every few minutes a visitor appears by the cart. Tapping it offers a boost (income ×2, rush ×2, cook speed ×2, or instant cash), claimed for free now and through a rewarded ad later.

**Architecture:** Visitor scheduling, boost timers and their economic effects live in pure core (`src/core/boosts.ts` plus hooks in `economy.ts` and `tick.ts`), saved in `GameState`. The scene draws the visitor from `GameState` on `sync()` and reports taps. A Preact modal claims the boost through an async `requestReward()` seam in `src/platform/rewards.ts`.

**Tech Stack:** TypeScript strict, Vitest, PixiJS 8, Preact + signals, break_infinity.js.

**Spec:** `docs/superpowers/specs/2026-12-14-random-events-design.md`

## Global Constraints

- Core (`src/core/`) imports nothing from render/ui/app/platform (`tests/core/purity.test.ts`).
- Save stays `CURRENT_SAVE_VERSION = 1`. Old saves migrate to defaults; bad values are rejected (`deserialize` returns null).
- Visitor randomness uses `eventSeed` only. The `rngSeed` sequence must be identical with or without visitors.
- Constants (`src/core/data.ts`): `FIRST_VISITOR_SEC = 180`, `VISITOR_MIN_SEC = 180`, `VISITOR_MAX_SEC = 360`, `VISITOR_STAY_SEC = 20`, `BOOST_SEC = 120`, `CASH_BOOST_SEC = 300`, `BOOST_FACTOR = 2`.
- Visitors only appear once `stations['som-tam'].level > 0`.
- The balance bot does not claim boosts unless `claimBoosts: true`. `tests/core/balance.test.ts` must pass unchanged.
- All player-facing text goes through `src/ui/i18n.ts` (TH and EN).

**Two refinements to the spec**, found while reading `src/main.ts` (tell the user):
1. `applyOffline` also runs on every app resume (the `visibilitychange` handler at `src/main.ts:94`). Clearing boosts there would wipe a boost after a 3-second app switch. Instead, boosts and the visitor **expire by the elapsed time**, and offline income is computed **without boosts**.
2. A rewarded ad can last longer than the visitor's 20 s stay. So while the claim modal is open the visitor is **engaged** and does not leave. This replaces "modal closes if the visitor leaves".

## Review Focus

1. App switched away briefly during a boost → the boost keeps its remaining time minus the time away; offline credit has no ×2 → Task 3.
2. Visitor tapped, then the player waits longer than 20 s in the modal (later, an ad) → the claim still works → Task 2.
3. Save closed mid-modal (`engaged: true`) → on load the visitor is not stuck engaged forever → Task 3.
4. Cash boost claimed while `income` is active → the amount includes the ×2 (intended, it is "current income"); with zero income it still pays the floor → Task 2.
5. Prestige with an active boost or visitor → both cleared and `eventSeed` carried over, not reset to a value derived from `rngSeed` → Task 3.

---

### Task 1: Visitor scheduling in core

**Files:**
- Create: `src/core/boosts.ts`
- Modify: `src/core/types.ts`, `src/core/data.ts`, `src/core/state.ts`, `src/core/tick.ts`
- Test: `tests/core/boosts.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `type BoostId = 'income' | 'rush' | 'speed' | 'cash'`
  - `type TimedBoostId = Exclude<BoostId, 'cash'>`
  - `interface Visitor { boost: BoostId; remainingSec: number; engaged: boolean }`
  - `GameState` gains:
    - `visitor: Visitor | null`
    - `visitorTimerSec: number`
    - `boosts: Partial<Record<TimedBoostId, number>>`
    - `eventSeed: number`
  - `GameEvent` gains:
    - `{ type: 'visitorArrived'; boost: BoostId }`
    - `{ type: 'visitorLeft' }`
    - `{ type: 'boostClaimed'; boost: BoostId; cash: Decimal | null }`
    - `{ type: 'boostEnded'; boost: TimedBoostId }`
- Produces (`boosts.ts`):
  - `BOOST_IDS: readonly BoostId[]` (order: income, rush, speed, cash)
  - `TIMED_BOOST_IDS: readonly TimedBoostId[]`
  - `isBoostId(x: unknown): x is BoostId`
  - `initialEventSeed(seed: number): number` returns `(seed ^ 0x5bd1e995) >>> 0`
  - `tickBoosts(s: GameState, dt: number, events: GameEvent[]): void`
  - `spawnVisitor(s: GameState, boost?: BoostId): GameEvent[]`, used by the tick and by the dev panel
- Defaults in `createInitialState`:
  - `visitor: null`
  - `visitorTimerSec: FIRST_VISITOR_SEC`
  - `boosts: {}`
  - `eventSeed: initialEventSeed(seed)`

- [ ] **Step 1: Write failing tests** in `tests/core/boosts.test.ts`. Use the `run(s, seconds)` helper from `tick.test.ts`, and `unlocked()` = `createInitialState(0, 7)` with `stations['som-tam'].level = 1`.
  - `no visitor while som-tam is locked`: `run(fresh, 1000)` → `s.visitor` is null and no `visitorArrived` event.
  - `first visitor after FIRST_VISITOR_SEC`: `run(unlocked(), 179)` → null; `run(…, 2)` more → `s.visitor` is `{ boost: one of BOOST_IDS, remainingSec ≈ 20, engaged: false }`, and a `visitorArrived` event with the same boost.
  - `visitor leaves after VISITOR_STAY_SEC`: after arrival, `run(s, 20.1)` → `s.visitor === null`, a `visitorLeft` event fires, and `VISITOR_MIN_SEC <= s.visitorTimerSec <= VISITOR_MAX_SEC`.
  - `an engaged visitor stays`: set `s.visitor.engaged = true`, `run(s, 60)` → visitor still there.
  - `timed boosts count down and end`: `s.boosts.income = 1`, `run(s, 1.1)` → `s.boosts.income` undefined, one `{ type: 'boostEnded', boost: 'income' }`.
  - `visitors never touch rngSeed`: two `unlocked()` states; on one, set `visitorTimerSec = 0` so a visitor spawns right away. Run both 600 s → identical `rngSeed` and identical `queue.map(c => c.stationId)`.
  - `spawnVisitor(s, 'cash')` sets that boost, and returns `[]` if a visitor is already present.
- [ ] **Step 2: Run** `npx vitest run tests/core/boosts.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
  - `tickBoosts`, in order:
    1. decrement each `s.boosts[id]`; when it reaches ≤ 0, delete it and push `boostEnded`
    2. if a visitor is present and not engaged, decrement its `remainingSec`; at ≤ 0 set `visitor = null`, reschedule, push `visitorLeft`
    3. otherwise, if no visitor and som-tam is unlocked, decrement `visitorTimerSec`; at ≤ 0 call `spawnVisitor`
  - The boost kind is uniform: `BOOST_IDS[floor(r * 4)]`.
  - Reschedule interval = `VISITOR_MIN_SEC + r * (VISITOR_MAX_SEC - VISITOR_MIN_SEC)`.
  - Each roll advances `s.eventSeed` via `nextRandom`.
  - Call `tickBoosts` in `tick()` right after `s.worldTimeSec += dtSec`.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass (existing tick/save tests included; save round-trip still holds because the fields serialize as plain JSON).
- [ ] **Step 5: Commit**: `feat(core): visitor scheduling and boost timers`

### Task 2: Boost effects and claiming

**Files:**
- Modify: `src/core/economy.ts`, `src/core/offline.ts`, `src/core/tick.ts`, `src/core/boosts.ts`
- Test: `tests/core/boosts.test.ts`, `tests/core/economy.test.ts`

**Interfaces:**
- Consumes: Task 1 types and `tickBoosts`.
- Produces (`economy.ts`):
  - `boostActive(s: GameState, id: TimedBoostId): boolean`, true when `(s.boosts[id] ?? 0) > 0`
  - `cookSecFor(s: GameState, def: StationDef, level: number): number`, which is `cookSec(def, level) / BOOST_FACTOR` while `speed` is active
  - `steadyIncomePerSec(s: GameState, chefsOnly: boolean): Decimal`, moved out of `offlineIncomePerSec`. With `chefsOnly = false`, every unlocked station counts as staffed.
- `globalMultiplier` ×`BOOST_FACTOR` while `income` is active.
- `spawnIntervalSec` ÷`BOOST_FACTOR` while `rush` is active.
- `offlineIncomePerSec(s)` = `hasManager ? steadyIncomePerSec(s, true) : 0`, unchanged in value.
- `tick.ts` `startCooking` uses `cookSecFor`.
- Produces (`boosts.ts`):
  - `boostCashAmount(s: GameState): Decimal` = max(`steadyIncomePerSec(s, false) × CASH_BOOST_SEC`, `10 × max over unlocked stations of profitPerDish × globalMultiplier`)
  - `engageVisitor(s): boolean`: sets `engaged = true`; false if there is no visitor
  - `dismissVisitor(s): GameEvent[]`: visitor leaves now and the next one is rescheduled → `[visitorLeft]`
  - `claimVisitor(s): GameEvent[]`: needs a visitor (engaged or not), else `[]`. Applies the boost (`cash` adds to `cash`, `lifetimeEarned` and `runEarned`; a timed boost sets `s.boosts[id] = BOOST_SEC`), clears the visitor, reschedules, and returns `[boostClaimed]`.

- [ ] **Step 1: Write failing tests.**
  - `economy.test.ts`:
    - `income boost doubles globalMultiplier`
    - `rush boost halves spawnIntervalSec`
    - `speed boost halves cookSecFor but not cookSec`
    - `offlineIncomePerSec is unchanged by the refactor`: compare to a hard-coded value from a fixed mid-game state, computed with the current code before refactoring
  - `boosts.test.ts`:
    - `claim income sets 120 s and schedules the next visitor`
    - `claim the same kind again resets the timer to 120, not 240`
    - `claim cash pays boostCashAmount into cash, lifetimeEarned and runEarned` (event `cash` equals the amount)
    - `boostCashAmount pays the floor with zero income`: fresh state with som-tam unlocked → amount ≥ `10 × profitPerDish(som-tam, 1)`
    - `claim works after an engaged visitor waited 60 s` (Review Focus 2)
    - `claimVisitor with no visitor returns [] and changes nothing`
    - `dismissVisitor emits visitorLeft`
- [ ] **Step 2: Run** `npx vitest run tests/core`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the interfaces above.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass, including `balance.test.ts`.
- [ ] **Step 5: Commit**: `feat(core): boost effects and visitor claim`

### Task 3: Offline, prestige and save

**Files:**
- Modify: `src/core/offline.ts`, `src/core/actions.ts`, `src/core/save.ts`, `src/core/boosts.ts`
- Test: `tests/core/offline.test.ts`, `tests/core/prestige.test.ts`, `tests/core/save.test.ts`

**Interfaces:**
- Produces: `expireBoosts(s: GameState, elapsedSec: number): void` in `boosts.ts`. It subtracts `elapsedSec` from each boost (deleting those ≤ 0) and from a non-engaged visitor (at ≤ 0 the visitor goes and the next is rescheduled). It emits no events. `visitorTimerSec` does not advance offline.
- `applyOffline`: compute `earned` with boosts ignored (call `offlineIncomePerSec` on `{ ...s, boosts: {} }`), then `expireBoosts(s, max(0, elapsed))`.
- `prestige`: add `eventSeed: s.eventSeed` to `keep`.
- `deserialize`:
  - Missing fields → defaults: `visitor: null`, `boosts: {}`, `visitorTimerSec: FIRST_VISITOR_SEC`, `eventSeed: initialEventSeed(rngSeed)`.
  - A loaded visitor always gets `engaged = false`.
  - Reject the save if any of these fails:
    - `visitor` is not null and not `{ isBoostId(boost), finite remainingSec ≥ 0 }`
    - `boosts` has keys outside `TIMED_BOOST_IDS` or values that aren't finite and ≥ 0
    - `visitorTimerSec` is not finite and ≥ 0
    - `eventSeed` is not an integer in [0, 0xffffffff]

- [ ] **Step 1: Write failing tests.**
  - `offline.test.ts`:
    - `offline income ignores an income boost`: same state with and without `boosts.income = 100` → equal `earned`
    - `a short gap keeps the rest of a boost`: `boosts.income = 120`, 30 s gap → 90 (Review Focus 1)
    - `a long gap ends boosts and an unengaged visitor`
  - `prestige.test.ts`: `move clears boosts and visitor, keeps eventSeed` (Review Focus 5).
  - `save.test.ts`:
    - `old save without visitor fields loads with defaults`: delete the 4 fields from the data, re-checksum as the existing migration tests do
    - `an engaged visitor loads unengaged` (Review Focus 3)
    - `rejects unknown boost id`
    - `rejects negative boost time`
- [ ] **Step 2: Run** `npx vitest run tests/core`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit**: `feat(core): boosts across offline, prestige and saves`

### Task 4: Balance bot option

**Files:** modify `src/core/bot.ts` and `tools/sim.ts`; test in `tests/core/balance.test.ts` (or a new `tests/core/bot.test.ts` if balance tests are slow).

**Interfaces:** `runBot(opts: { …existing; claimBoosts?: boolean })`. When true, call `claimVisitor(s)` every step a visitor is present. `sim.ts` gains a boolean flag `--boosts`.

- [ ] **Step 1: Failing test** `claiming boosts reaches the first move sooner`: `runBot({ seconds: 2*3600, tapsPerSec: 2, claimBoosts: true }).firstPrestigeReadySec` < the same run without boosts (or non-null where the other is null).
- [ ] **Step 2: Run** it. Expected: FAIL (the option is ignored, so the times are equal).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Then run `npm run sim -- --hours 2 --taps 2` here and at commit `8d8cd42` (in a temporary worktree), and diff the two `sim-out.csv` files. Expected: identical without `--boosts`.
- [ ] **Step 5: Commit**: `feat(sim): optional boost claiming in balance bot`

### Task 5: Cues, sounds and the reward seam

**Files:**
- Create: `src/platform/rewards.ts`
- Modify: `src/app/feedback.ts`, `src/platform/sound.ts`, `src/platform/haptics.ts`
- Test: `tests/app/feedback.test.ts`, `tests/platform/sound.test.ts`

**Interfaces:**
- `Cue` gains `'visitor' | 'boost'`.
- `cuesFromTick` maps `visitorArrived` → `'visitor'`.
- `'boost'` is emitted by the UI via `actCue`.
- `SCORE.visitor`: a short two-note "ding-dong". `SCORE.boost`: a rising 4-note arpeggio, distinct from `unlock`.
- In `haptics.ts`, `visitor` → light impact, `boost` → success notification.
- `rewards.ts` exports `requestReward(): Promise<boolean>`, which resolves `true` now. Its doc comment says AdMob rewarded ads plug in here.

- [ ] **Step 1: Failing tests**:
  - `cuesFromTick emits visitor for visitorArrived`
  - existing sound tests that iterate over all cues should cover the new entries; add `boost and unlock sound different`
- [ ] **Step 2: Run** `npx vitest run tests/app tests/platform`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: pass.
- [ ] **Step 5: Commit**: `feat: visitor and boost cues, reward seam`

### Task 6: Visitor in the scene

**Files:**
- Create: `src/render/visitorLook.ts`
- Modify: `src/render/scene.ts`, `src/art/characters.ts` (props only, if needed), `src/main.ts`
- Test: `tests/render/visitorLook.test.ts`

**Interfaces:**
- `visitorLook(boost: BoostId): { spec: Omit<FrameSpec, 'view' | 'anim' | 'frame'>; prop: Sprite }`. It reuses `customerFrame` with a fixed, distinct outfit per kind, plus a prop sprite:

  | Boost | Visitor | Prop |
  |---|---|---|
  | income | reviewer | camera |
  | rush | tour guide | small flag |
  | speed | auntie | ladle |
  | cash | rider | helmet + delivery box |

  Check `FrameSpec` at `src/art/characters.ts:704` for the real field names.
- `ShopScene.onVisitorTap: () => void`
- `sync(s)` reads `s.visitor`:
  - visitor appears → walks in from the screen edge to a spot left of the cart, not in the queue path
  - visitor present → stands there with the `EMOTES.excl` bubble bobbing; a hit area on it calls `onVisitorTap`
  - visitor becomes null → walks off and is removed
- A soft warm glow on the cart while any timed boost is active.
- In `main.ts`: `scene.onVisitorTap = () => { if (controller.dispatch(engageVisitor)) { visitorPrompt.value = true; bump() } }`. Hide the hit area while `homeOpen` or the tutorial is active.

- [ ] **Step 1: Failing test** `visitorLook gives each boost a distinct look and prop` (four outfits and four props are pairwise different).
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** `visitorLook`, then the scene wiring.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit`. Expected: pass. `themes.test.ts` snapshots are unchanged; if they change, the glow leaked into the theme bake.
- [ ] **Step 5: Commit**: `feat(render): visitors by the cart`

### Task 7: Claim modal, boost chips, i18n, dev panel

**Files:**
- Create: `src/ui/VisitorModal.tsx`
- Modify: `src/ui/store.ts`, `src/ui/Hud.tsx`, `src/ui/hud.css`, `src/ui/i18n.ts`, `src/ui/dev/DevPanel.tsx`
- Test: `tests/ui/format.test.ts`, if a countdown formatter is added there

**Interfaces:**
- `store.ts`: `visitorPrompt = signal(false)`.
- `VisitorModal`, mounted next to `UnlockModal`:
  - snapshot `s.visitor.boost` with `usePresence`
  - title `t('visitor_<boost>')`, a flavour line, and the effect line
  - [ไม่เป็นไร] → `act(dismissVisitor)` and close
  - [รับ] → `if (await requestReward()) actCue('boost', (x) => claimVisitor(x).length > 0)`, then close and `controller().save()`
  - the backdrop click counts as dismiss
- `BoostChips` in `hud-top` under the cash bar: one chip per active timed boost with icon + `m:ss` countdown, `aria-label` from i18n. No chip for `cash`.
- i18n keys, TH and EN for each:
  - `visitor_income|rush|speed|cash` (the visitor's name)
  - `visitorLine_*` (flavour line)
  - `boostEffect_*` (effect line)
  - `claim`, `noThanks`
- DevPanel row "ผู้มาเยือน": 4 buttons, each `act((st) => spawnVisitor(st, id))`.

- [ ] **Step 1: Failing test** (only if a `formatCountdown(sec: number): string` helper is added to `src/ui/format.ts`): `120 → '2:00'`, `5.2 → '0:06'` (rounds up), `0 → '0:00'`.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement** the modal, chips, i18n and dev row.
- [ ] **Step 4: Run** `npm test && npm run build`. Expected: all pass, typecheck clean.
- [ ] **Step 5: Commit**: `feat(ui): visitor claim modal and boost chips`

### Task 8: Play-through and docs

- [ ] **Step 1:** `npm run dev`, Chrome at 390×844. Dev panel → spawn each of the 4 visitors → tap → [รับ]. Check:
  - the chip counts down from 2:00
  - money/customers/cooking visibly speed up
  - cash jumps for the rider
- [ ] **Step 2:** Spawn a visitor and ignore it → it walks off after 20 s. Tap one, wait 30 s in the modal → [รับ] still works.
- [ ] **Step 3:** Mid-boost, switch tabs for 10 s and return → the chip shows about 10 s less and the offline credit has no ×2. Reload → the chip resumes.
- [ ] **Step 4:** Switch to EN on Home → visitor text is English.
- [ ] **Step 5:** Update the "ระบบอื่น" section of `docs/game-overview.md` with a line on visitors and boosts. Commit: `docs: visitors in game overview`
