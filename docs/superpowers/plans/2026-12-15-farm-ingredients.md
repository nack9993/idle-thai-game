# Farm + Ingredients Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every dish uses ingredients per cook. The player grows them on a farm screen (tap to plant and harvest). When the pantry runs short, the market fills the gap and that cost comes out of the dish's payout.

**Architecture:** Pure sim in `src/core/`. A new `farm.ts` holds plots, crops and the pantry. Recipes and crop tables go in `data.ts`. `startCooking` draws from the pantry and stores how many units came from the market, and `serve` takes their cost out of the payout. The farm persists across prestige; the pantry resets. UI: a 4th hotbar tab swaps the Pixi stage to a top-down `FarmScene` (plots, pens with roaming animals) with a Preact `FarmHud` overlay. Approved mockup: https://claude.ai/artifact/C23tY4GVxEk8QCi1cCr64g

**Tech Stack:** TypeScript strict, Vitest, Preact + signals, PixiJS 8, break_infinity.js.

**Spec:** `docs/superpowers/specs/2026-12-15-farm-ingredients-design.md`

## Global Constraints
- `src/core/` never imports render/ui/app/platform (`tests/core/purity.test.ts`).
- `MARKET_SHARE = 0.3`. Payout = `profitPerDish × globalMultiplier × (1 − MARKET_SHARE × marketUnits / recipeUnits)`.
- 8 ingredients: `'pork' | 'poultry' | 'seafood' | 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'`. TH: หมู, ไก่/ไข่, อาหารทะเล, ข้าว, แป้ง/เส้น, ผักสมุนไพร, ผลไม้, ชา/นม.
- Farm starts with 2 plant plots (max 9) and 3 pens (pig pen, chicken coop, shrimp pond; fixed, not buyable). Plots grow only `PlantId`; pens give only their `AnimalId`. Planting/feeding is free. Ripe crops never rot. Harvest over the pantry cap is clipped.
- Farm upgrade price = table price × `LOCATIONS[locationIndex].profitMultiplier`.
- `prestige()` keeps `farm`, sets `pantry` to all 0.
- `CURRENT_SAVE_VERSION` stays 1. Old saves migrate; bad data → `deserialize` returns null.
- All new UI strings TH + EN in `src/ui/i18n.ts`. Code, comments and commits in English.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **Cash ฿0 + empty pantry at a new game**: the player can still cook and serve (payout 70%), never stuck. → Task 3 test `pays 70% at zero cash with an empty pantry`.
2. **Prestige mid-cook**: a dish cooking with pantry units when the player moves must not carry `marketUnits` into the new run, and the farm must survive. → Task 2 test `prestige keeps farm and plots, clears pantry and stations`.
3. **Old save from before the farm** (with a dish mid-cook) loads with 2 empty plots, an empty pantry, and `marketUnits` 0. → Task 5 test `migrates a pre-farm save mid-cook`.
4. **Long offline with a farmhand**: harvest cycles during the gap are capped by the pantry cap and never go negative or NaN. → Task 4 test `farmhand offline harvest respects the cap`.
5. **Tapping a plot that is growing (not ripe)**: does nothing and loses nothing. → Task 2 test `harvest on an unripe plot is a no-op`.

---

### Task 1: Ingredient, recipe, crop and farm data

**Files:**
- Modify: `src/core/types.ts`, `src/core/data.ts`, `src/core/state.ts`
- Test: `tests/core/data.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `type IngredientId = 'pork' | 'poultry' | 'seafood' | 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'`
  - `type Recipe = Partial<Record<IngredientId, number>>`
  - `interface CropDef { id: IngredientId; nameTh: string; nameEn: string; growSec: number; yield: number }`
  - `type AnimalId = 'pork' | 'poultry' | 'seafood'`, `type PlantId = 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'`
  - `interface Plot { crop: PlantId | null; plantedAtSec: number }`, `interface Pen { startedAtSec: number | null }`
  - `type FarmUpgradeId = 'fertilizer' | 'barn'`
  - `interface FarmState { plots: Plot[]; pens: Record<AnimalId, Pen>; fertilizer: number; barn: number; hasFarmhand: boolean }`
  - `GameState.farm: FarmState`, `GameState.pantry: Record<IngredientId, number>`
  - `StationState.cooking: { customerId: number; remainingSec: number; marketUnits: number } | null`, `StationState.readyMarketUnits: number`
- Produces (data.ts): `INGREDIENT_IDS: readonly IngredientId[]`, `ANIMAL_IDS: readonly AnimalId[]`, `PLANT_IDS: readonly PlantId[]`, `RECIPES: Record<DishId, Recipe>`, `CROPS: Record<IngredientId, CropDef>`, `MARKET_SHARE = 0.3`, `START_PLOTS = 2`, `MAX_PLOTS = 9`, `PLOT_COSTS: readonly number[]` (index = plots owned − START_PLOTS), `FARM_UPGRADES: Record<FarmUpgradeId, { tiers: readonly DecorTier[] }>`, `BASE_PANTRY_CAP`, `FARMHAND_COST`.

- [ ] **Step 1: Write the failing tests** in `tests/core/data.test.ts`

```ts
it('gives every dish a recipe of 1–3 units', () => {
  for (const menu of Object.values(MENUS)) for (const d of Object.values(menu)) {
    const units = Object.values(RECIPES[d.id]).reduce((a, b) => a + b!, 0)
    expect(units, d.id).toBeGreaterThanOrEqual(1)
    expect(units, d.id).toBeLessThanOrEqual(3)
  }
})
it('uses every ingredient in some recipe', () => {
  const used = new Set(Object.values(RECIPES).flatMap((r) => Object.keys(r)))
  for (const id of INGREDIENT_IDS) expect(used.has(id), id).toBe(true)
})
it('matches the spec recipes', () => {
  expect(RECIPES['moo-ping']).toEqual({ pork: 1 })
  expect(RECIPES['tom-yum-kung']).toEqual({ seafood: 1, herb: 2 })
  expect(RECIPES['cha-thai']).toEqual({ tea: 2 })
})
it('has one plot price per buyable plot', () => expect(PLOT_COSTS).toHaveLength(MAX_PLOTS - START_PLOTS))
it('starts a new game with 2 empty plots and an empty pantry', () => {
  const s = createInitialState(0)
  expect(s.farm).toEqual({ plots: [{ crop: null, plantedAtSec: 0 }, { crop: null, plantedAtSec: 0 }], pens: { pork: { startedAtSec: null }, poultry: { startedAtSec: null }, seafood: { startedAtSec: null } }, fertilizer: 0, barn: 0, hasFarmhand: false })
  expect(Object.values(s.pantry)).toEqual(INGREDIENT_IDS.map(() => 0))
  expect(s.stations['moo-ping'].readyMarketUnits).toBe(0)
})
```

- [ ] **Step 2: Run** `npx vitest run tests/core/data.test.ts`. Expected: FAIL (`RECIPES` not exported).

- [ ] **Step 3: Implement** the types and tables. `RECIPES` copies the spec's 25-cell table exactly (ไก่ = `poultry`, ทะเล = `seafood`, ผัก = `herb`). Starting numbers (Task 6 retunes them):
  - `CROPS` growSec/yield: herb 30/4, fruit 45/4, tea 60/5, rice 90/8, flour 90/8, poultry 150/10, pork 180/12, seafood 240/14.
  - `PLOT_COSTS = [100, 600, 3000, 15000, 60000, 250000, 1e6]`
  - `FARM_UPGRADES.fertilizer` tiers (cost, yield ×): `[500, 1.5], [20000, 2.5], [1e6, 4]`
  - `FARM_UPGRADES.barn` tiers (cost, cap): `[300, 50], [10000, 150], [3e5, 500]`; `BASE_PANTRY_CAP = 20`
  - `FARMHAND_COST = 25000`
  - `createInitialState` adds `farm` and `pantry` as tested, with `readyMarketUnits: 0` on each station.

- [ ] **Step 4: Run** `npx vitest run tests/core/data.test.ts`. Expected: PASS. Then run `npx tsc --noEmit`. Fix compile errors where `cooking` objects are built (`tick.ts` sets `marketUnits: 0` for now).

- [ ] **Step 5: Commit** `feat(core): add ingredients, recipes, crops and farm state`

---

### Task 2: Farm logic and farm actions

**Files:**
- Create: `src/core/farm.ts`
- Modify: `src/core/actions.ts` (farm actions, prestige), `src/core/types.ts` (event)
- Test: `tests/core/farm.test.ts`, `tests/core/prestige.test.ts`

**Interfaces:**
- Consumes: Task 1 types/tables.
- Produces (farm.ts):
  - `recipeFor(s: GameState, id: StationId): Recipe` (via `dishFor(s.locationIndex, id)`)
  - `recipeUnits(r: Recipe): number`
  - `pantryCap(s: GameState): number` (base or barn tier value)
  - `cropYield(s: GameState, crop: IngredientId): number` (`round(CROPS[crop].yield × fertilizer value)`; fertilizer tier 0 = ×1)
  - `plotProgress(s: GameState, i: number): number`, `penProgress(s: GameState, a: AnimalId): number` (0..1; 0 when empty)
  - `isRipe(s: GameState, i: number): boolean`, `penReady(s: GameState, a: AnimalId): boolean`
  - `ripeCount(s: GameState): number` (ripe plots + ready pens)
  - `addToPantry(s: GameState, id: IngredientId, n: number): number` (returns the amount actually added, clipped at the cap)
  - `farmUpgradeCost(s: GameState, id: FarmUpgradeId): Decimal`, `plotCost(s: GameState): Decimal`, `farmhandCost(s: GameState): Decimal` (table × location multiplier; `D(Infinity)` when maxed)
- Produces (actions.ts): `plant(s, i: number, crop: PlantId): boolean`, `harvest(s, i: number): GameEvent[]`, `startPen(s, a: AnimalId): boolean`, `collectPen(s, a: AnimalId): GameEvent[]`, `harvestAll(s): GameEvent[]`, `buyPlot(s): boolean`, `buyFarmUpgrade(s, id: FarmUpgradeId): boolean`, `hireFarmhand(s): boolean`
- Produces (types.ts): event `{ type: 'harvested'; from: { plot: number } | { pen: AnimalId }; crop: IngredientId; amount: number }`

- [ ] **Step 1: Write failing tests** in `tests/core/farm.test.ts`:
  - `plant sets crop and plantedAtSec = worldTimeSec; fails on a planted or out-of-range plot`
  - `ripens after growSec`: plant rice at t=0, `worldTimeSec = 89.9` → `isRipe` false; at 90 → true; `plotProgress` at 45 = 0.5.
  - `harvest on an unripe plot is a no-op`: returns `[]`, crop and pantry unchanged.
  - `harvest adds yield, empties the plot, emits harvested`: rice ripe (90 s) → pantry.rice 8, plot `crop: null`, event `{ type: 'harvested', from: { plot: 0 }, crop: 'rice', amount: 8 }`.
  - `pens work like plots`: `startPen(s,'pork')` at t=0; ready at 180 s; `collectPen` → pantry.pork 12, pen `startedAtSec: null`, event `from: { pen: 'pork' }`. `startPen` on a running pen → false.
  - `plant refuses an animal`: `plant(s, 0, 'pork' as never)` → false.
  - `harvestAll collects every ripe plot and ready pen`, and leaves growing ones alone.
  - `harvest clips at the pantry cap`: pantry.rice = 15, cap 20 → event amount 5, pantry 20.
  - `fertilizer multiplies yield`: fertilizer 1 → rice yield 12, pork pen yield 18.
  - `farm prices scale with location`: `locationIndex = 1` → `plotCost` = 300 (100 × 3).
  - `buyPlot pays and adds an empty plot; stops at 9`.
  - `hireFarmhand pays once`.

  In `tests/core/prestige.test.ts`: `prestige keeps farm and plots, clears pantry and stations`. Set up a farm with 3 plots, a running pork pen, fertilizer 1, pantry.pork 10, and a station cooking with `marketUnits: 1`. After `prestige`, the farm is deep-equal to before, the pantry is all 0, and the station `cooking` is null.

- [ ] **Step 2: Run** `npx vitest run tests/core/farm.test.ts tests/core/prestige.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** `prestige` adds `farm: s.farm` to `keep`; `createInitialState` already gives an empty pantry.

- [ ] **Step 4: Run** the same tests. Expected: PASS.

- [ ] **Step 5: Commit** `feat(core): farm plots, harvest and farm upgrades`

---

### Task 3: Cooking draws ingredients; the market cuts the payout

**Files:**
- Modify: `src/core/tick.ts`, `src/core/types.ts` (served event), `src/core/economy.ts`
- Test: `tests/core/tick.test.ts` (+ fix existing amount assertions in `tests/core/*.test.ts` that assume full payout: give those states a full pantry via a test helper `stock(s)` so their numbers stay)

**Interfaces:**
- Consumes: `recipeFor`, `recipeUnits` (Task 2).
- Produces:
  - `drawIngredients(s: GameState, r: Recipe): number` in farm.ts: takes what the pantry has, returns the units missing.
  - `marketFactor(marketUnits: number, recipeUnits: number): number` in economy.ts = `1 − MARKET_SHARE × marketUnits / recipeUnits`
  - served event gains `marketCost: Decimal` (gross − net; `D(0)` when nothing came from the market)
  - farmhand: inside `tick`, when `s.farm.hasFarmhand`, collect every ripe plot (replant the same crop) and every ready pen (restart it) at the current `worldTimeSec`.

- [ ] **Step 1: Write failing tests** in `tests/core/tick.test.ts`:
  - `pays 70% at zero cash with an empty pantry`: new game, cook + serve moo-ping → amount 0.7, `marketCost` 0.3, cash 0.7.
  - `pays 100% when the pantry covers the recipe and uses it up`: pantry.pork 1 → amount 1, pantry.pork 0, `marketCost` 0.
  - `pays partially for a partly covered recipe`: switch moo-ping to a 3-unit dish (`locationIndex = 4`, khao-soi: flour 1, poultry 1, herb 1), stock only flour 1 → factor `1 − 0.3 × 2/3 = 0.8`.
  - `draws at cook start, not at serve`: after `tapStation` starts cooking, pantry is already decremented and `cooking.marketUnits` is set. After the dish is ready, `readyMarketUnits` equals it.
  - `chef auto-cook draws the same way`: with a chef + pantry.pork 1, after the tick that starts cooking, pantry.pork is 0.
  - `farmhand harvests and replants ripe plots`: farmhand + rice planted at 0 → after `run(s, 90)`, pantry.rice 8 and the plot holds rice with `plantedAtSec ≈ 90`. Same test for a pork pen at 180 s.

- [ ] **Step 2: Run** `npx vitest run tests/core/tick.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** in `startCooking`: `marketUnits = drawIngredients(s, recipeFor(s, id))`. On ready, move it to `readyMarketUnits`. In `serve`: net = gross × `marketFactor`, then reset `readyMarketUnits` to 0. The farmhand pass runs right after `tickBoosts`.

- [ ] **Step 4: Run** `npm test`. Expected: all pass (existing tests fixed with `stock(s)`; the balance test may fail and is fixed in Task 6. If so, mark it `it.skip` with a `// re-enabled in Task 6` comment).

- [ ] **Step 5: Commit** `feat(core): dishes use ingredients, market cost comes out of the payout`

---

### Task 4: Offline and cash boost account for ingredients

**Files:**
- Modify: `src/core/offline.ts`, `src/core/boosts.ts`, `src/core/farm.ts`
- Test: `tests/core/offline.test.ts`, `tests/core/boosts.test.ts`

**Interfaces:**
- Produces (farm.ts):
  - `drawForDishes(s: GameState, dishes: number): number`: takes units for `dishes` dishes, split evenly across the recipes of chef-run open stations. Returns the covered fraction 0..1 of the units needed.
  - `farmhandOffline(s: GameState, elapsedSec: number): void`: for each planted plot and running pen (`startedAtSec` in place of `plantedAtSec`), full cycles = `floor((worldTimeSec_before + elapsed − plantedAtSec) / growSec)`. Add cycles × yield (clipped at the cap) and set `plantedAtSec` to the start of the cycle in progress. Call it before income is drawn, so fresh stock is used.
- `applyOffline`: gross = as today. `dishes = gross / mean net-of-nothing payout of the chef stations`. `covered = drawForDishes`. Earned = gross × `(1 − MARKET_SHARE × (1 − covered))`.
- `boostCashAmount`: steady income × `(1 − MARKET_SHARE)` *(my call: the cash boost assumes market prices and doesn't touch the pantry)*.

- [ ] **Step 1: Write failing tests:**
  - `offline earns 70% of the old amount with an empty pantry` (reuse the existing offline fixture and compare with ×0.7).
  - `offline uses pantry stock first`: give enough stock for every dish → earns 100%, and the pantry goes down by the expected units.
  - `farmhand offline harvest respects the cap`: farmhand, rice planted and pork pen running, 2 h gap → pantry.rice and pantry.pork equal the cap, timers within their last cycle, no NaN.
  - `without a farmhand, crops ripen offline but are not harvested`.
  - boosts: `cash boost pays 5 min of income at market prices`.

- [ ] **Step 2: Run** `npx vitest run tests/core/offline.test.ts tests/core/boosts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): offline income draws ingredients; farmhand works offline`

---

### Task 5: Save migration

**Files:**
- Modify: `src/core/save.ts`
- Test: `tests/core/save.test.ts`

**Interfaces:**
- Produces: `migrateFarm(d: Record<string, unknown>): boolean`, called in `deserialize` after `migrateVisitors`.
  - Missing `farm` → `{ plots: 2 × { crop: null, plantedAtSec: 0 }, pens: all `{ startedAtSec: null }`, fertilizer: 0, barn: 0, hasFarmhand: false }`. Missing `pantry` → all 0.
  - Each station: missing `readyMarketUnits` → 0; `cooking` without `marketUnits` → 0.
  - Validate: plots length 2..9; crop is a `PlantId` or null; pens has exactly the 3 animals, each `startedAtSec` null or finite ≥ 0; `plantedAtSec` finite ≥ 0; fertilizer/barn integer 0..tiers; `hasFarmhand` boolean; pantry has every ingredient, finite, ≥ 0; `marketUnits`/`readyMarketUnits` finite ≥ 0. Anything else → false (save rejected).

- [ ] **Step 1: Write failing tests:**
  - `round-trips farm and pantry`
  - `migrates a pre-farm save mid-cook`: build a v1 save JSON without `farm`/`pantry`, with moo-ping `cooking: { customerId, remainingSec }`. Expect it to load with defaults and `marketUnits` 0.
  - `rejects a bad farm`: 10 plots → null; plot crop `'pork'` (an animal) → null; missing pen → null; pantry.pork −1 → null.
- [ ] **Step 2: Run** `npx vitest run tests/core/save.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Build test saves with the existing `checksum` helper, the same way the visitor migration tests do.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): migrate saves to the farm`

---

### Task 6: Bot farms; sim flag; retune balance

**Files:**
- Modify: `src/core/bot.ts`, `tools/sim.ts`, `src/core/data.ts` (farm numbers), `tests/core/balance.test.ts`

**Interfaces:**
- `runBot(opts: { …existing; farmEverySec?: number })`. Default `0` = no farm. Every `farmEverySec`: `harvestAll`, restart empty pens, then plant each empty plot with the plant whose `demand − pantry` is largest. Demand = units per minute the open stations' recipes use at the current customer rate.
- `options()` adds plot, fertilizer, barn and farmhand purchases. Gain heuristic: `income × MARKET_SHARE × Δcoverage`, where coverage = min(1, farm units/min ÷ demand units/min).
- `BotReport` gains `farmCoverage: number` (mean covered fraction over the run).
- `tools/sim.ts`: `--farm-every <sec>` (default `150`). Print `farmCoverage`.

- [ ] **Step 1: Update tests** in `tests/core/balance.test.ts`. The existing describes use `farmEverySec: 150` and keep their bounds unchanged (dish gaps 2–5 min, first prestige 1–2 h, 1–4 h per location). Add a describe `no-farm player`:
  - `still reaches the first prestige within 3.5 h`: `runBot({ seconds: 4 * 3600, tapsPerSec: 2, farmEverySec: 0 })`.
  - `is slower than the farming player`: farm prestige time < no-farm prestige time.
  - `a farming player covers 60–100% of ingredients`: `farmCoverage` between 0.6 and 1.
- [ ] **Step 2: Run** `npx vitest run tests/core/balance.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the bot policy and the sim flag.
- [ ] **Step 4: Tune.** Loop `npm run sim -- --hours 4 --taps 2 --farm-every 150` and `--farm-every 0`. Adjust `CROPS`, `PLOT_COSTS`, `FARM_UPGRADES`, `BASE_PANTRY_CAP` and `FARMHAND_COST` until the balance test passes. Touch station/lease/decor numbers only if the farming bot misses a bound by >15% after the farm tuning. If so, note which numbers changed and why in the commit body.
- [ ] **Step 5: Run** `npm test`. Expected: all pass (remove any `it.skip` from Task 3).
- [ ] **Step 6: Commit** `feat(balance): bot farms; retune farm numbers`

---

### Task 7: Farm pixel art

**Files:**
- Create: `src/art/farm.ts`
- Test: `tests/art/farm.test.ts`

**Interfaces:**
- Produces (all `Sprite` from `src/art/pixels.ts`, drawn in the same palette style; the mockup's sprites are a starting point):
  - `INGREDIENT: Record<IngredientId, Sprite>` (10×10, used by pantry, recipes and product bubbles)
  - `PLANT_RIPE: Record<PlantId, Sprite>`, `SPROUT`, `SEEDLING` (12×12). Growth stage *(my call)*: progress < 0.4 → `SPROUT`, < 1 → `SEEDLING`, ripe → `PLANT_RIPE[crop]`.
  - `ANIMAL: Record<AnimalId, Sprite>`, side view facing right (pig, chicken, shrimp), plus `ANIMAL_STEP: Record<AnimalId, Sprite>` as the second walk frame
  - `TREE`, `TREE_FRUIT`, `BARN`, `COMPOST`, `HIRE_SIGN`, `FARMHAND`, `PRICE_SIGN`, `PLOT_HOLE`
  - `ICON.farm` (hotbar)

- [ ] **Step 1: Write failing test:** `every farm sprite has equal-length rows using only palette keys`. Iterate over all exports; reuse the palette check in `tests/art/pixels.test.ts`.
- [ ] **Step 2: Run** `npx vitest run tests/art/farm.test.ts`. Expected: FAIL.
- [ ] **Step 3: Draw** the sprites. Add the farm sprites to the `sprites.html` preview.
- [ ] **Step 4: Run** the test, and look at `sprites.html` in `npm run dev`. Expected: PASS, readable at scale 4.
- [ ] **Step 5: Commit** `feat(art): farm sprites`

---

### Task 8: Farm scene, overlay and hotbar tab

**Files:**
- Create: `src/render/critters.ts` (pure roaming logic), `src/render/farmScene.ts` (Pixi), `src/render/farmLayout.ts` (pure positions), `src/ui/FarmHud.tsx`
- Modify: `src/main.ts` (scene swap), `src/ui/store.ts` (`Tab` += `'farm'`, `selectedSeed = signal<PlantId>('herb')`), `src/ui/Hud.tsx` (`TABS.farm`, 4th `TabButton`; render `<FarmHud />` when `openTab.value === 'farm'` in place of a sheet), `src/ui/hud.css` (hotbar `repeat(4, …)` at lines 127 and 401; farm overlay), `src/ui/i18n.ts`, `src/app/feedback.ts` (`Cue` += `'harvest'`), `src/platform/sound.ts`
- Test: `tests/render/critters.test.ts`, `tests/render/farmLayout.test.ts`, `tests/app/feedback.test.ts`

**Interfaces:**
- `critters.ts`:
  - `interface Critter { x: number; y: number; face: 1 | -1; mode: 'walk' | 'idle' | 'peck'; untilSec: number; fromX: number; fromY: number; startSec: number }`
  - `herdSize: Record<AnimalId, number>` = `{ pork: 2, poultry: 3, seafood: 3 }`
  - `spawnHerd(a: AnimalId, box: Rect, seed: number): Critter[]`
  - `stepCritter(c: Critter, box: Rect, nowSec: number, rand: () => number, canPeck: boolean): void`. When `nowSec ≥ untilSec`: 55% walk to a point within ±46 px x / ±26 px y (clamped to `box`), at speed 35 px/s (shrimp 50); 15% peck for 1 s (not shrimp); else idle 0.6–2 s. `face` follows the x direction.
  - `critterPos(c: Critter, nowSec: number): { x: number; y: number }` (linear interpolation while walking)
- `farmLayout.ts`: `farmLayout(w: number, h: number): { pens: Record<AnimalId, Rect>; plots: Rect[]; barn: Rect; compost: Rect; sign: Rect }` for a portrait screen, matching the mockup's arrangement (pens row on top, 3×3 field in the middle, buildings row above the overlay's seed bar).
- `FarmScene` (same shape as `ShopScene`): `constructor(app, formatCash, dpr)`, `resize(w, h)`, `update(dtSec, s: GameState)`, `play(events)` (harvest floats), `onPlotTap(fn: (i: number) => void)`, `onPenTap(fn: (a: AnimalId) => void)`, `onObjectTap(fn: (id: 'barn' | 'compost' | 'sign') => void)`, `visible: boolean`. Animal size lerps baby→adult with `penProgress`. Under `prefers-reduced-motion`, critters don't step.
- `main.ts`: create both scenes; `effect(() => { farm.visible = openTab.value === 'farm'; shop.visible = !farm.visible })`. Tick both scenes' `play` with the same events. Plot tap: empty → `plant(s, i, selectedSeed.value)`, ripe → `harvest`, next locked → `buyPlot`. Pen tap: empty → `startPen`, ready → `collectPen`.
- `FarmHud.tsx`:
  - cash bar
  - pantry board (8 counts / cap; red when 0 and used by an open station's recipe, gold when full)
  - seed bar (5 `PlantId` seeds, `aria-pressed`, a label with name + grow time + yield)
  - "เก็บหมด (n)" when `ripeCount(s) ≥ 2` → `harvestAll`
  - upgrade popover for barn / compost / sign, opened from `onObjectTap`
- i18n keys (TH / EN):
  - tabs and labels: `tabFarm` ฟาร์ม/Farm, `farmTitle` ฟาร์มหลังบ้าน/Backyard Farm, `harvestAll` เก็บหมด/Harvest all, `buyPlot` ซื้อแปลง/Buy plot, `market` ตลาด/Market, `plantLabel` ปลูก/Plant
  - pens: `penPork` คอกหมู/Pig pen, `penPoultry` เล้าไก่/Chicken coop, `penSeafood` บ่อกุ้ง/Shrimp pond, `feed` ให้อาหาร/Feed, `stockShrimp` ปล่อยลูกกุ้ง/Stock shrimp
  - upgrades: `barn` ยุ้งฉาง/Barn, `barnDesc` เก็บวัตถุดิบได้มากขึ้น/Holds more stock, `fertilizer` กองปุ๋ย/Compost, `fertilizerDesc` ผลผลิตทุกแปลงและคอก/Yield of every plot and pen, `farmhand` คนงานฟาร์ม/Farmhand, `farmhandDesc` เก็บแล้วปลูกหรือเลี้ยงต่อให้เอง ตอนปิดเกมด้วย/Harvests and restarts for you, even offline, `hire` จ้างคนงาน/Hire
  - ingredients: `ing_<id>` for all 8

- [ ] **Step 1: Write failing tests:**
  - critters: `stays inside its box over 10 000 steps` (seeded rand), `faces the way it walks`, `shrimp never peck`, `critterPos interpolates halfway at mid-walk`.
  - farmLayout: `9 plots, 3 pens and 3 objects, none overlapping, all inside 390×844 above the overlay (y < h − 180)`, and the same at 430×932.
  - feedback: `maps harvested to the harvest cue`.
- [ ] **Step 2: Run** `npx vitest run tests/render/critters.test.ts tests/render/farmLayout.test.ts tests/app/feedback.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `critters.ts` and `farmLayout.ts`. Tests pass.
- [ ] **Step 4: Implement** `FarmScene`, `FarmHud`, the hotbar tab and the scene swap in `main.ts`.
- [ ] **Step 5: Verify.** `npm test` and `npm run build` pass. Then `npm run dev` in Chrome at 390×844, against the mockup:
  - the farm tab swaps to the farm, and the shop keeps earning (cash rises)
  - plant with the seed bar → it grows → harvest → the pantry rises
  - feed the pig pen → pigs walk, face their direction and grow → collect
  - harvest-all shows at 2+ ripe
  - barn / compost / sign open the popover and buying works
  - the hotbar fits 4 tabs + move
- [ ] **Step 6: Commit** `feat(farm): top-down farm scene with roaming animals`

---

### Task 9: Recipes in the stations panel and a market tag on serve

**Files:**
- Modify: `src/ui/panels/StationsPanel.tsx`, `src/render/scene.ts` (`play`: `served`), `src/render/cashText.ts` or the `floatAmount` helper
- Test: none new in core. This task is visual: verify in the browser.

- Station row `<small>`: after the per-dish price, recipe icons (`INGREDIENT`, scale 1.5–2) each followed by the pantry count. Use class `short` (red) when the pantry has less than the recipe needs, with `t('market')` as its title.
- Serve float: shows the net amount as today. When `e.marketCost.gt(0)`, a second smaller line `ตลาด −฿X` / `Market −฿X` in a muted colour under it.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** in Chrome at 390×844. With an empty pantry, serve moo-ping: the float shows ฿0.7 + "ตลาด −฿0.3", and the row shows pork 0 in red. After a harvest, the next serve has no market line. `npm run build` passes.
- [ ] **Step 3: Commit** `feat(ui): show recipes and market cost`

---

### Task 10: Tutorial step and docs

**Files:**
- Modify: `src/app/tutorial.ts`, `src/ui/i18n.ts`, `docs/game-overview.md`
- Test: `tests/app/tutorial.test.ts`

- New last step `{ id: 'farm', dish: FIRST, need: () => null, waiting: () => false, done: (s) => s.farm.plots.some((p) => p.crop !== null) || Object.values(s.farm.pens).some((p) => p.startedAtSec !== null) || Object.values(s.pantry).some((n) => n > 0), targets: [{ dom: 'tab-farm' }] }`.
- Strings: `tutFarm`: TH `ร้านเริ่มใช้วัตถุดิบแล้ว ไปเลี้ยงหมูที่ฟาร์ม`, EN `Dishes now use ingredients: raise pigs on the farm`.
- `docs/game-overview.md`: new section "ฟาร์มและวัตถุดิบ" (recipes table, market 30%, farm upgrades, prestige keeps the farm), and update the tests count.

- [ ] **Step 1: Write failing tests:** `farm step is done once any plot is planted`. Also check that a save whose step value equals the old `TUTORIAL_DONE` (5) still shows the farm step. That is intended: existing players get the farm hint once.
- [ ] **Step 2: Run** `npx vitest run tests/app/tutorial.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement**, and update the docs.
- [ ] **Step 4: Run** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(tutorial): farm step; docs: farm overview`

---

## Final verification
- `npm test` all green; `npm run build` clean.
- `npm run sim -- --hours 4 --taps 2 --farm-every 150` vs `--farm-every 0`: the farming bot's times are about the same as before; no-farm is clearly slower.
- In Chrome at 390×844, the spec's end-to-end list: plant → harvest → pantry; feed a pen → animals roam → collect; serve with/without stock; the farm tab while the shop keeps selling; prestige keeps plots; reload keeps everything; an old save loads.
