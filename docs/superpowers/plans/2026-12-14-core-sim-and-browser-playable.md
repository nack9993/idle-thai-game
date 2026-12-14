# Street-Food Idle: Core Sim + Browser-Playable Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a deterministic, unit-tested idle-restaurant simulation (Milestone 1) and a playable browser build with placeholder art (Milestone 2).

**Architecture:** `src/core/` is pure TypeScript with no DOM or Pixi imports. It mutates a `GameState` through `tick()` and action functions, which return `GameEvent[]` for the renderer. `src/render/` (PixiJS v8) draws the state and plays events. `src/ui/` (Preact + @preact/signals) is a DOM overlay for the HUD and menus. `src/app/` holds the fixed-step loop, autosave and offline-on-load, and talks to storage only through a `src/platform/` interface.

**Tech Stack:** Node 24, Vite 6, TypeScript 5 (strict), Vitest 3, break_infinity.js, PixiJS 8, Preact 10 + @preact/signals, tsx (runs the sim script).

**Spec:** `docs/superpowers/specs/2026-12-14-streetfood-idle-design.md`

## Global Constraints

- `src/core/**` must not import from `pixi.js`, `preact`, `src/render`, `src/ui`, `src/app` or `src/platform`. Task 1 adds a test that enforces this.
- Use `Decimal` from `break_infinity.js` for cash, lifetime earnings, costs and profits. Use plain `number` for levels, seconds and counts.
- Fixed simulation step: `STEP_SEC = 0.1`.
- Offline earnings: base cap 2 h (`7200` s). They need a hired manager. A negative elapsed time gives 0.
- Autosave every 10 s, and also when the page becomes hidden.
- Station milestones are at levels 25, 50 and 100.
- No interstitial ads. No ads or IAP code at all in this plan (that is Milestone 5).
- UI copy lives in `src/ui/i18n.ts` with `th` (default) and `en` keys. No hard-coded user-facing strings in components.
- Locations in order: `soi`, `talad-nat`, `tuek-thaew`, `yaowarat`, `hang`.
- Dishes in order: `moo-ping`, `som-tam`, `pad-thai`, `kuay-tiew`, `cha-thai`.
- Commit messages: Conventional Commits, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Huge frame delta** (tab backgrounded, rAF resumes with dt = 90 s): the game must not freeze. Run at most `MAX_STEPS_PER_FRAME = 50` steps and drop the rest. The rest is covered by offline-on-resume. Test in Task 8.
2. **Corrupt, tampered or unknown-version save:** the game starts a new game instead of crashing, and keeps the bad blob under `sfi.save.corrupt`. Test in Task 6 and Task 8.
3. **Clock rollback or a future-dated `lastSavedAt`:** offline gives 0, and `lastSavedAt` is reset to now so the next session is not blocked. Test in Task 5.
4. **Very large numbers:** cash of `1e300` must survive a save round-trip exactly and format as `1.00e300`. Test in Task 6 and in the `formatCash` test of Task 10.
5. **Buying without enough cash, or the same purchase twice in one frame:** the purchase returns `false`, cash never goes negative, and nothing changes. Test in Task 3.

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, index.html
src/core/
  decimal.ts      re-export Decimal + D(x) helper
  rng.ts          mulberry32 seeded RNG (state stored in GameState)
  types.ts        all core types
  data.ts         STATIONS, LOCATIONS, UPGRADES, STAFF tables (balance knobs)
  economy.ts      pure formulas (no state mutation)
  state.ts        createInitialState
  actions.ts      purchases + tapStation + prestige
  tick.ts         tick(state, dt): customers, cooking, serving, automation
  offline.ts      offlineIncomePerSec, applyOffline
  save.ts         serialize / deserialize (version + checksum)
src/platform/storage.ts      KeyValueStore interface + localStorage impl + memory impl
src/app/controller.ts        GameController: fixed-step loop, autosave, load + offline
src/render/scene.ts          Pixi scene: stations, customers, floating numbers
src/render/layout.ts         pure position math (testable)
src/ui/i18n.ts, src/ui/format.ts, src/ui/store.ts, src/ui/Hud.tsx, src/ui/panels/*.tsx
src/main.ts
tools/sim.ts                 greedy bot → CSV + summary
tests/**                     mirrors src
```

---

### Task 1: Scaffold, Decimal, RNG, types, data tables

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/core/decimal.ts`, `src/core/rng.ts`, `src/core/types.ts`, `src/core/data.ts`
- Test: `tests/core/rng.test.ts`, `tests/core/data.test.ts`, `tests/core/purity.test.ts`

**Interfaces:**
- Produces:
  - `decimal.ts`: `export { Decimal }` and `export const D = (x: number | string | Decimal) => new Decimal(x)`
  - `rng.ts`: `nextRandom(seed: number): [value: number, nextSeed: number]`. The value is in [0,1) and the function is pure.
  - `types.ts`:
    ```ts
    export type StationId = 'moo-ping'|'som-tam'|'pad-thai'|'kuay-tiew'|'cha-thai'
    export type UpgradeId = 'seats'|'promo'|'tips'
    export interface StationDef { id: StationId; nameTh: string; nameEn: string; emoji: string;
      unlockCost: number; baseProfit: number; baseCookSec: number; baseLevelCost: number;
      levelCostGrowth: number; chefCost: number }
    export interface LocationDef { id: string; nameTh: string; nameEn: string;
      profitMultiplier: number; prestigeRequirement: number }  // lifetime earned this run
    export interface UpgradeDef { id: UpgradeId; baseCost: number; growth: number; maxLevel: number }
    export interface Customer { id: number; stationId: StationId; waitedSec: number }
    export interface StationState { level: number /*0 = locked*/; hasChef: boolean;
      cooking: { customerId: number; remainingSec: number } | null; readyFor: number | null }
    export interface GameState { version: 1; rngSeed: number; nextCustomerId: number;
      cash: Decimal; lifetimeEarned: Decimal; runEarned: Decimal; stars: number; locationIndex: number;
      stations: Record<StationId, StationState>; upgrades: Record<UpgradeId, number>;
      hasWaiter: boolean; hasManager: boolean; queue: Customer[]; spawnTimerSec: number;
      lastSavedAt: number /*epoch ms*/ }
    export type GameEvent =
      | { type: 'customerArrived'; customer: Customer }
      | { type: 'cookStarted'; stationId: StationId; customerId: number }
      | { type: 'dishReady'; stationId: StationId; customerId: number }
      | { type: 'served'; stationId: StationId; customerId: number; amount: Decimal }
    ```
  - `data.ts`: `STATIONS: readonly StationDef[]` (in dish order), `STATION_BY_ID: Record<StationId, StationDef>`, `LOCATIONS: readonly LocationDef[]`, `UPGRADES: Record<UpgradeId, UpgradeDef>`, `WAITER_COST = 500`, `MANAGER_COST = 5000`, `BASE_SEATS = 3`, `BASE_SPAWN_SEC = 3`, `MILESTONES = [25, 50, 100] as const`, `BASE_OFFLINE_CAP_SEC = 7200`, `STEP_SEC = 0.1`

Starting balance values. Task 7 tunes them.

| id | th | emoji | unlockCost | baseProfit | baseCookSec | baseLevelCost | growth | chefCost |
|---|---|---|---|---|---|---|---|---|
| moo-ping | หมูปิ้ง | 🍢 | 0 | 1 | 2 | 5 | 1.15 | 25 |
| som-tam | ส้มตำ | 🥗 | 100 | 8 | 4 | 60 | 1.15 | 300 |
| pad-thai | ผัดไทย | 🍜 | 1500 | 60 | 6 | 800 | 1.15 | 4000 |
| kuay-tiew | ก๋วยเตี๋ยว | 🍲 | 20000 | 450 | 8 | 10000 | 1.15 | 50000 |
| cha-thai | ชาไทย | 🧋 | 250000 | 3000 | 5 | 120000 | 1.15 | 600000 |

Locations: `soi` ซอยหน้าบ้าน ×1 req 1e6, `talad-nat` ตลาดนัด ×3 req 1e8, `tuek-thaew` ตึกแถว ×9 req 1e10, `yaowarat` เยาวราช ×27 req 1e12, `hang` ห้าง ×81 req `Infinity`.
Upgrades: `seats` base 50 growth 3 max 7; `promo` base 100 growth 2.5 max 20; `tips` base 200 growth 2.2 max 20.

- [ ] **Step 1:** Run `git init`, `npm create vite@latest . -- --template preact-ts`, remove the demo files, then add the devDeps `vitest tsx` and the deps `break_infinity.js pixi.js @preact/signals`. Add the scripts `"test": "vitest run"` and `"sim": "tsx tools/sim.ts"`. Set `tsconfig` `strict: true`.
- [ ] **Step 2: Write the failing tests**
  - `rng.test.ts`: `nextRandom(42)` called twice gives the same `[v, s]`. Chaining it 1000 times from 1 keeps every v in [0,1), and the mean is within 0.45–0.55.
  - `data.test.ts`: `STATIONS.map(s=>s.id)` equals the dish order. `unlockCost` strictly increases. `STATIONS[0].unlockCost === 0`. `LOCATIONS.map(l=>l.id)` equals the location order. `profitMultiplier` strictly increases.
  - `purity.test.ts`: reads every file in `src/core/` and expects none to match `/from ['"](pixi\.js|preact|.*\/(render|ui|app|platform)\/)/`.
- [ ] **Step 3:** Run `npx vitest run tests/core`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement the four core files with the values above.
- [ ] **Step 5:** Run `npx vitest run tests/core`. Expected: PASS. Also run `npx tsc --noEmit`, which must be clean.
- [ ] **Step 6:** Commit `chore: scaffold vite+preact+vitest; feat(core): types, data, rng`.

### Task 2: Economy formulas

**Files:** Create `src/core/economy.ts`. Test `tests/core/economy.test.ts`.

**Interfaces:**
- Consumes: Task 1 data and types.
- Produces (all pure):
  - `milestonesReached(level: number): number`: the count of `MILESTONES` that are ≤ level
  - `cookSec(def: StationDef, level: number): number`: `baseCookSec / 2` when level ≥ 25, otherwise `baseCookSec`
  - `profitPerDish(def: StationDef, level: number): Decimal`: `baseProfit * level * 2^(count of [50,100] ≤ level)`
  - `levelCost(def: StationDef, level: number): Decimal`: the cost to go from `level` to `level+1`. At level 0 it is `unlockCost` (or 0). Otherwise it is `baseLevelCost * growth^(level-1)`.
  - `upgradeCost(id: UpgradeId, level: number): Decimal`: `baseCost * growth^level`
  - `seatCapacity(state: GameState): number`: `BASE_SEATS + upgrades.seats`
  - `spawnIntervalSec(state: GameState): number`: `BASE_SPAWN_SEC / (1 + 0.25 * upgrades.promo)`
  - `globalMultiplier(state: GameState): Decimal`: `LOCATIONS[locationIndex].profitMultiplier * (1 + 0.1*stars) * (1 + 0.1*upgrades.tips)`

- [ ] **Step 1: Write the failing tests.** Use moo-ping:
  - `profitPerDish(lv1) = 1`, `lv49 = 49`, `lv50 = 100`, `lv100 = 400`
  - `cookSec(lv24) = 2`, `cookSec(lv25) = 1`
  - `levelCost(som-tam, 0) = 100`, `levelCost(moo-ping, 1) = 5`, `levelCost(moo-ping, 2) ≈ 5.75`
  - `upgradeCost('seats', 2) = 450`
  - On a state with stars 10, tips 0 and location 0, `globalMultiplier = 2`
  - `spawnIntervalSec` with promo 4 is `1.5`
- [ ] **Step 2:** Run `npx vitest run tests/core/economy.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the functions.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): economy formulas`.

Note: these tests need a `GameState`. Write a local `makeState()` fixture in the test for now. Task 3 replaces it with `createInitialState`.

### Task 3: Initial state and purchase actions

**Files:** Create `src/core/state.ts` and `src/core/actions.ts`. Test `tests/core/actions.test.ts`.

**Interfaces:**
- Produces:
  - `createInitialState(nowMs: number, seed = 1): GameState`. Cash is 0. moo-ping has level 1. Every other station has level 0. All upgrades are at 0. No staff. The queue is empty. `spawnTimerSec = 0`.
  - `buyStationLevel(s: GameState, id: StationId): boolean`. Level 0 → 1 is the unlock.
  - `hireChef(s, id): boolean`. Fails if the station is locked or already has a chef.
  - `hireWaiter(s): boolean` and `hireManager(s): boolean`. Both are one-time.
  - `buyUpgrade(s, id: UpgradeId): boolean`. Fails at `maxLevel`.
  - `canAfford(s, cost: Decimal): boolean`
  - Every purchase checks cash before it changes anything, and returns false without changes when it fails.

- [ ] **Step 1: Write the failing tests:**
  - Cash 4: `buyStationLevel(moo-ping)` returns false, and cash and level stay the same.
  - Cash 5: the purchase returns true, the level becomes 2 and cash becomes 0. A second call in a row returns false (Review Focus 5).
  - Cash 99: `buyStationLevel(som-tam)` is false. At cash 100 it is true and som-tam's level becomes 1.
  - `hireChef('pad-thai')` on a locked station returns false even with cash 1e9.
  - `hireWaiter` twice: the second call returns false.
  - `buyUpgrade('seats')` at level 7 returns false.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS. Switch the Task 2 test fixture over to `createInitialState`.
- [ ] **Step 5:** Commit `feat(core): initial state and purchases`.

### Task 4: Tick simulation and tapping

**Files:** Create `src/core/tick.ts`. Modify `src/core/actions.ts` (add `tapStation`). Test `tests/core/tick.test.ts`.

**Interfaces:**
- Produces:
  - `tick(s: GameState, dtSec: number): GameEvent[]`
  - `tapStation(s: GameState, id: StationId): GameEvent[]`

Rules, in this order on every tick:
1. **Spawn:** `spawnTimerSec += dt`. While it is ≥ `spawnIntervalSec`: subtract the interval, and if `queue.length < seatCapacity`, push a customer. The customer's `stationId` is a uniform pick among unlocked stations using `nextRandom(rngSeed)`, and the seed is updated. Emit `customerArrived`. A full queue means the customer is lost silently.
2. **Cook:** for each station with `cooking`, subtract dt from `remainingSec`. At ≤ 0, set `readyFor = customerId`, set `cooking = null`, and emit `dishReady`.
3. **Serve (waiter):** if `hasWaiter`, every station with `readyFor` is served right away (see the serve rule).
4. **Auto-start (chef):** for each station with `hasChef`, where `cooking` and `readyFor` are both null, start cooking for the oldest queued customer whose `stationId` matches and who is not yet assigned. Emit `cookStarted`.
5. `waitedSec += dt` for each customer in the queue.

- **Serve rule:** remove the customer from the queue. `amount = profitPerDish * globalMultiplier`. Add `amount` to `cash`, `lifetimeEarned` and `runEarned`. Set `readyFor = null`. Emit `served`.
- **`tapStation`:** if `readyFor` is set, serve it. Otherwise, if the station is idle and a matching customer is queued, start cooking. Otherwise do nothing and return `[]`. A customer counts as "assigned" when some station's `cooking.customerId` or `readyFor` equals their id.

- [ ] **Step 1: Write the failing tests** (seed 1, only moo-ping unlocked):
  - `tick(s, 3)` gives one `customerArrived` for moo-ping.
  - `tapStation` → `cookStarted`. Then `tick(s, 2)` → `dishReady`. Then `tapStation` → `served` with amount 1, cash becomes 1 and the queue is empty.
  - With 3 seats, `tick(s, 30)` in 0.1 steps leaves the queue length at 3 and no higher.
  - With the chef and waiter hired, 60 s of 0.1-step ticks gives cash > 0 without any taps.
  - Determinism: two states with the same seed and the same tick sequence end up deep-equal.
  - `tapStation` on a locked station returns `[]`.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): tick simulation and tap`.

### Task 5: Offline earnings and prestige

**Files:** Create `src/core/offline.ts`. Modify `src/core/actions.ts` (add `prestige`). Test `tests/core/offline.test.ts` and `tests/core/prestige.test.ts`.

**Interfaces:**
- Produces:
  - `offlineIncomePerSec(s: GameState): Decimal`. If there is no manager, it is 0. Otherwise it is `min(capacity, demand) * globalMultiplier`, where:
    - `capacity = Σ over stations with a chef of profitPerDish / cookSec`
    - `demand = (1 / spawnIntervalSec) * mean(profitPerDish over unlocked) * (chefStations / unlockedStations)`
  - `offlineCapSec(s: GameState): number`. It returns `BASE_OFFLINE_CAP_SEC` (upgrades come later).
  - `applyOffline(s: GameState, nowMs: number): { seconds: number; earned: Decimal }`. Elapsed is `(nowMs - lastSavedAt)/1000`. Clamp it to [0, cap]. If elapsed < 0, return 0 seconds. Credit cash, lifetimeEarned and runEarned. Always set `lastSavedAt = nowMs`.
  - `prestigeStarsFor(s: GameState): number` = `floor(sqrt(runEarned / 1e6) * 10)`
  - `canPrestige(s): boolean`. True when `runEarned ≥ LOCATIONS[locationIndex].prestigeRequirement` and a next location exists.
  - `prestige(s: GameState, nowMs: number): boolean`. Adds stars, increments `locationIndex`, and resets everything else through `createInitialState`. It keeps `stars`, `lifetimeEarned`, `rngSeed` and `locationIndex`.

- [ ] **Step 1: Write the failing tests:**
  - With no manager, `applyOffline` earns 0.
  - With a manager and a chef on moo-ping lv1 (capacity 0.5/s, demand (1/3)*1*1 ≈ 0.333/s), 100 s away earns ≈ 33.3.
  - 10 h away is capped at 7200 s.
  - `lastSavedAt` set 1 h in the future gives 0 seconds and earned 0, and `lastSavedAt` becomes now (Review Focus 3).
  - `canPrestige` is false at runEarned 999999 and true at 1e6. After `prestige`: stars = 10, locationIndex = 1, cash = 0, and moo-ping is level 1.
  - At the last location, `canPrestige` is false.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): offline earnings and prestige`.

### Task 6: Save serialization

**Files:** Create `src/core/save.ts`. Test `tests/core/save.test.ts`.

**Interfaces:**
- Produces:
  - `serialize(s: GameState): string`. Output is JSON `{ v: 1, data, sum }`. Decimals are stored as strings. `sum` is the FNV-1a 32-bit hex of `JSON.stringify(data)`.
  - `deserialize(raw: string): GameState | null`. It returns null on bad JSON, a sum mismatch, an unknown `v` or missing fields. It never throws.
  - `CURRENT_SAVE_VERSION = 1`

- [ ] **Step 1: Write the failing tests:**
  - A round-trip of a mid-game state is deep-equal (compare Decimals with `.eq`).
  - Cash `D('1e300')` round-trips exactly (Review Focus 4).
  - Changing one char of `data` gives null. `'{'` gives null. `v: 99` gives null (Review Focus 2).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(core): versioned save with checksum`.

### Task 7: Balance sim bot and tuning

**Files:** Create `tools/sim.ts` and `src/core/bot.ts`. Test `tests/core/balance.test.ts`. Modify `src/core/data.ts` (tune values only).

**Interfaces:**
- Produces:
  - `runBot(opts: { seconds: number; tapsPerSec: number; seed?: number }): BotReport`, where `BotReport = { unlockTimesSec: Partial<Record<StationId, number>>; firstPrestigeReadySec: number | null; samples: { t: number; cash: string; runEarned: string }[] }`
  - The bot ticks at `STEP_SEC`. It taps every station `tapsPerSec` times a second, round-robin. Each step it buys the purchase with the best payback. "Best payback" is the lowest cost divided by income gained: unlocks and level-ups use the profitPerDish delta / cookSec; chef/waiter/manager/upgrades are scored as cost / current income per sec / 2. It samples every 60 s.
  - `tools/sim.ts` takes `--hours N --taps T`. It writes `sim-out.csv` (t,cash,runEarned) and prints the unlock times and the prestige time.

- [ ] **Step 1: Write the failing test** `balance.test.ts` with `runBot({ seconds: 2*3600, tapsPerSec: 2 })`:
  - Every station unlocks within the first 60 min.
  - Each gap between consecutive unlocks is between 120 s and 300 s, counted from t=0 to som-tam and then between dishes (spec: a new dish every 2–5 min).
  - `firstPrestigeReadySec` is between 3600 and 7200.
- [ ] **Step 2:** Run `npx vitest run tests/core/balance.test.ts`. Expected: FAIL (the bot does not exist yet, and later the curve may miss).
- [ ] **Step 3:** Implement the bot and the script.
- [ ] **Step 4:** Run `npm run sim -- --hours 2 --taps 2`. Tune only the numbers in `data.ts` (costs, profits, growth, prestige requirement) until the balance test passes. Record the final table in the commit body.
- [ ] **Step 5:** Run `npm test`. Expected: all PASS. The economy tests that pin moo-ping values may need updating, but only when the table changed, and the change must be noted in the commit.
- [ ] **Step 6:** Commit `feat(tools): balance bot; tune first-hour curve`.

### Task 8: Storage adapter and GameController

**Files:** Create `src/platform/storage.ts` and `src/app/controller.ts`. Test `tests/app/controller.test.ts`.

**Interfaces:**
- Consumes: core `tick`, `applyOffline`, `serialize`, `deserialize`, `createInitialState`.
- Produces:
  - `interface KeyValueStore { get(key: string): Promise<string | null>; set(key: string, v: string): Promise<void> }`, plus `localStorageStore` and `createMemoryStore()`
  - `SAVE_KEY = 'sfi.save'` and `CORRUPT_KEY = 'sfi.save.corrupt'`
  - `MAX_STEPS_PER_FRAME = 50`, `AUTOSAVE_SEC = 10`
  - `class GameController`:
    - `constructor(store: KeyValueStore, now: () => number)`
    - `state: GameState`
    - `load(): Promise<{ offline: { seconds: number; earned: Decimal } }>`
    - `frame(dtSec: number): GameEvent[]` accumulates dt and runs whole `STEP_SEC` ticks, at most 50 per frame, and drops the rest. When the accumulated autosave time reaches 10 s it calls `save()` and does not await it.
    - `save(): Promise<void>` sets `lastSavedAt = now()` and then writes.
    - `dispatch<T>(fn: (s: GameState) => T): T` runs actions against the state.
  - On load, if the store holds a blob that does not deserialize, copy it to `CORRUPT_KEY` and start new.

- [ ] **Step 1: Write the failing tests** (memory store, fake `now`):
  - `frame(0.35)` runs 3 ticks. The next `frame(0.05)` runs 1 tick, because the remainder carries over.
  - `frame(90)` returns without hanging, runs exactly 50 ticks and leaves no backlog: the next `frame(0.1)` runs 1 tick (Review Focus 1).
  - After 10 s of frames, the store holds a valid save.
  - `load()` with `'garbage'` in the store gives a fresh state, and `CORRUPT_KEY` holds `'garbage'` (Review Focus 2).
  - Save, advance fake now by 100 s, then `load()`: `offline.seconds === 100` when the state has a manager.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests. Expected: PASS.
- [ ] **Step 5:** Commit `feat(app): game controller with fixed-step loop and autosave`.

### Task 9: Pixi scene (placeholder art)

**Files:** Create `src/render/layout.ts` and `src/render/scene.ts`. Test `tests/render/layout.test.ts`.

**Interfaces:**
- Consumes: `GameState`, `GameEvent`, `STATIONS`.
- Produces:
  - `layout.ts` (pure):
    - `stationRect(index: number, viewW: number, viewH: number): { x; y; w; h }`. Five stations sit in a single row across the top 45% of a portrait view, with 16 px gutters.
    - `queueSlot(i: number, viewW, viewH): { x; y }`. Slots sit along the bottom 40%, left to right.
  - `class ShopScene`:
    - `constructor(app: Application)`
    - `sync(s: GameState): void` redraws station lock/level/progress bars and customer positions.
    - `play(events: GameEvent[]): void` floats a `+฿` number on `served` and makes the station pop on `dishReady`.
    - `onStationTap: (id: StationId) => void`
    - `resize(w, h)`
  - Placeholder art: a rounded rect in the station colour, the emoji, the Thai name and a level label. A locked station is greyed out and shows its unlock cost. Customers are circles that tween to their slot over 0.3 s. A cook progress bar sits under each station.

- [ ] **Step 1: Write the failing test** `layout.test.ts`: for 390×844, all 5 station rects lie inside the view and do not overlap, and queue slots 0..9 stay inside the view.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement `layout.ts`, then `scene.ts`. The scene has no unit tests and is checked in Task 10.
- [ ] **Step 4:** Run `npx vitest run tests/render`. Expected: PASS. Run `npx tsc --noEmit`. Expected: clean.
- [ ] **Step 5:** Commit `feat(render): placeholder shop scene`.

### Task 10: Preact HUD, wiring, browser play

**Files:** Create `src/ui/i18n.ts`, `src/ui/format.ts`, `src/ui/store.ts`, `src/ui/Hud.tsx`, `src/ui/panels/StationsPanel.tsx`, `src/ui/panels/StaffPanel.tsx`, `src/ui/panels/UpgradesPanel.tsx`, `src/ui/OfflineModal.tsx`, `src/main.ts` and `index.html`. Test `tests/ui/format.test.ts`.

**Interfaces:**
- Consumes: `GameController`, `ShopScene`, core actions and economy.
- Produces:
  - `formatCash(d: Decimal): string`. Below 1e6 it is grouped with commas, prefixed `฿`, and has no decimals. Up to 1e15 it uses suffixes `K M B T` with 2 decimals (`฿1.50M`). Above that it uses `฿1.00e300`.
  - `t(key: keyof typeof th, lang?: 'th' | 'en'): string`
  - `store.ts` holds `version = signal(0)`, bumped after every frame and every dispatch. Panels read `controller.state` and subscribe to `version`.
  - `main.ts` creates the Pixi `Application` and the controller, awaits `load()`, shows `OfflineModal` when `earned > 0`, and drives `app.ticker` → `controller.frame(dt)` → `scene.play(events)` + `scene.sync(state)` + version bump. It calls `save()` on `visibilitychange` to hidden.
  - HUD layout (portrait):
    - Top bar: cash and location name.
    - Bottom tab bar: ร้าน / พนักงาน / อัปเกรด, each opening a bottom-sheet panel.
    - Buy buttons are disabled when the player cannot afford them.
    - A prestige button shows when `canPrestige`, with a confirm sheet that shows the stars gained.

- [ ] **Step 1: Write the failing test** `format.test.ts`: 0 gives `฿0`, 1234 gives `฿1,234`, 1.5e6 gives `฿1.50M`, 2e12 gives `฿2.00T`, 1e300 gives `฿1.00e300`.
- [ ] **Step 2:** Run the test. Expected: FAIL.
- [ ] **Step 3:** Implement the UI files and `main.ts`.
- [ ] **Step 4:** Run `npm test` and `npx tsc --noEmit`. Expected: all PASS and clean.
- [ ] **Step 5: Browser check.** Run `npm run dev` and open it at 390×844 in Chrome:
  - Tapping หมูปิ้ง cooks and serves, and cash goes up with a floating `+฿1`.
  - som-tam can be bought once cash reaches ฿100.
  - Hiring a chef and the waiter makes income arrive without taps.
  - Reload after 30 s with a manager shows the offline modal.
  - Hiding the tab for 2 min and coming back does not freeze the game.
  - The console has no errors.
- [ ] **Step 6:** Commit `feat(ui): HUD, panels, browser-playable build`.

---

## Out of scope (later milestones)
Juice, sound and tutorial (M3). Capacitor, native storage and safe area (M4). Ads, IAP, analytics and boosts (M5). Real art, more content and EN copy pass (M6).
