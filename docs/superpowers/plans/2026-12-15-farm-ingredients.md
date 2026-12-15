# Farm + Ingredients Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every dish uses ingredients per cook. The player grows them on a farm screen (tap to plant and harvest). When the pantry runs short, the market fills the gap and that cost comes out of the dish's payout.

**Architecture:** Pure sim in `src/core/`. A new `farm.ts` holds plots, crops and the pantry. Recipes and crop tables go in `data.ts`. `startCooking` draws from the pantry and stores how many units came from the market, and `serve` takes their cost out of the payout. The farm persists across prestige; the pantry resets. UI: a 4th hotbar tab opens a Preact `FarmPanel`.

**Tech Stack:** TypeScript strict, Vitest, Preact + signals, PixiJS 8, break_infinity.js.

**Spec:** `docs/superpowers/specs/2026-12-15-farm-ingredients-design.md`

## Global Constraints
- `src/core/` never imports render/ui/app/platform (`tests/core/purity.test.ts`).
- `MARKET_SHARE = 0.3`. Payout = `profitPerDish × globalMultiplier × (1 − MARKET_SHARE × marketUnits / recipeUnits)`.
- 8 ingredients: `'pork' | 'poultry' | 'seafood' | 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'`. TH: หมู, ไก่/ไข่, อาหารทะเล, ข้าว, แป้ง/เส้น, ผักสมุนไพร, ผลไม้, ชา/นม.
- Farm starts with 2 plots, max 9. Planting is free. Ripe crops never rot. Harvest over the pantry cap is clipped.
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
  - `interface Plot { crop: IngredientId | null; plantedAtSec: number }`
  - `type FarmUpgradeId = 'fertilizer' | 'barn'`
  - `interface FarmState { plots: Plot[]; fertilizer: number; barn: number; hasFarmhand: boolean }`
  - `GameState.farm: FarmState`, `GameState.pantry: Record<IngredientId, number>`
  - `StationState.cooking: { customerId: number; remainingSec: number; marketUnits: number } | null`, `StationState.readyMarketUnits: number`
- Produces (data.ts): `INGREDIENT_IDS: readonly IngredientId[]`, `RECIPES: Record<DishId, Recipe>`, `CROPS: Record<IngredientId, CropDef>`, `MARKET_SHARE = 0.3`, `START_PLOTS = 2`, `MAX_PLOTS = 9`, `PLOT_COSTS: readonly number[]` (index = plots owned − START_PLOTS), `FARM_UPGRADES: Record<FarmUpgradeId, { tiers: readonly DecorTier[] }>`, `BASE_PANTRY_CAP`, `FARMHAND_COST`.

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
  expect(s.farm).toEqual({ plots: [{ crop: null, plantedAtSec: 0 }, { crop: null, plantedAtSec: 0 }], fertilizer: 0, barn: 0, hasFarmhand: false })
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
  - `plotProgress(s: GameState, i: number): number` (0..1; 0 for an empty plot)
  - `isRipe(s: GameState, i: number): boolean`
  - `addToPantry(s: GameState, id: IngredientId, n: number): number` (returns the amount actually added, clipped at the cap)
  - `farmUpgradeCost(s: GameState, id: FarmUpgradeId): Decimal`, `plotCost(s: GameState): Decimal`, `farmhandCost(s: GameState): Decimal` (table × location multiplier; `D(Infinity)` when maxed)
- Produces (actions.ts): `plant(s, i: number, crop: IngredientId): boolean`, `harvest(s, i: number): GameEvent[]`, `buyPlot(s): boolean`, `buyFarmUpgrade(s, id: FarmUpgradeId): boolean`, `hireFarmhand(s): boolean`
- Produces (types.ts): event `{ type: 'harvested'; plot: number; crop: IngredientId; amount: number }`

- [ ] **Step 1: Write failing tests** in `tests/core/farm.test.ts`:
  - `plant sets crop and plantedAtSec = worldTimeSec; fails on a planted or out-of-range plot`
  - `ripens after growSec`: plant pork at t=0, `worldTimeSec = 179.9` → `isRipe` false; at 180 → true; `plotProgress` at 90 = 0.5.
  - `harvest on an unripe plot is a no-op`: returns `[]`, crop and pantry unchanged.
  - `harvest adds yield, empties the plot, emits harvested`: pork ripe → pantry.pork 12, plot `crop: null`, event `{ type: 'harvested', plot: 0, crop: 'pork', amount: 12 }`.
  - `harvest clips at the pantry cap`: pantry.pork = 15, cap 20 → event amount 5, pantry 20.
  - `fertilizer multiplies yield`: fertilizer 1 → pork yield 18.
  - `farm prices scale with location`: `locationIndex = 1` → `plotCost` = 300 (100 × 3).
  - `buyPlot pays and adds an empty plot; stops at 9`.
  - `hireFarmhand pays once`.

  In `tests/core/prestige.test.ts`: `prestige keeps farm and plots, clears pantry and stations`. Set up a farm with 3 plots, fertilizer 1, pantry.pork 10, and a station cooking with `marketUnits: 1`. After `prestige`, the farm is deep-equal to before, the pantry is all 0, and the station `cooking` is null.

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
  - farmhand: inside `tick`, for each ripe plot when `s.farm.hasFarmhand`, call `harvest` and replant the same crop at the current `worldTimeSec`.

- [ ] **Step 1: Write failing tests** in `tests/core/tick.test.ts`:
  - `pays 70% at zero cash with an empty pantry`: new game, cook + serve moo-ping → amount 0.7, `marketCost` 0.3, cash 0.7.
  - `pays 100% when the pantry covers the recipe and uses it up`: pantry.pork 1 → amount 1, pantry.pork 0, `marketCost` 0.
  - `pays partially for a partly covered recipe`: switch moo-ping to a 3-unit dish (`locationIndex = 4`, khao-soi: flour 1, poultry 1, herb 1), stock only flour 1 → factor `1 − 0.3 × 2/3 = 0.8`.
  - `draws at cook start, not at serve`: after `tapStation` starts cooking, pantry is already decremented and `cooking.marketUnits` is set. After the dish is ready, `readyMarketUnits` equals it.
  - `chef auto-cook draws the same way`: with a chef + pantry.pork 1, after the tick that starts cooking, pantry.pork is 0.
  - `farmhand harvests and replants ripe plots`: farmhand + pork planted at 0 → after `run(s, 180)`, pantry.pork 12 and the plot holds pork with `plantedAtSec ≈ 180`.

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
  - `farmhandOffline(s: GameState, elapsedSec: number): void`: for each planted plot, full cycles = `floor((worldTimeSec_before + elapsed − plantedAtSec) / growSec)`. Add cycles × yield (clipped at the cap) and set `plantedAtSec` to the start of the cycle in progress. Call it before income is drawn, so fresh stock is used.
- `applyOffline`: gross = as today. `dishes = gross / mean net-of-nothing payout of the chef stations`. `covered = drawForDishes`. Earned = gross × `(1 − MARKET_SHARE × (1 − covered))`.
- `boostCashAmount`: steady income × `(1 − MARKET_SHARE)` *(my call: the cash boost assumes market prices and doesn't touch the pantry)*.

- [ ] **Step 1: Write failing tests:**
  - `offline earns 70% of the old amount with an empty pantry` (reuse the existing offline fixture and compare with ×0.7).
  - `offline uses pantry stock first`: give enough stock for every dish → earns 100%, and the pantry goes down by the expected units.
  - `farmhand offline harvest respects the cap`: farmhand, pork planted, 2 h gap → pantry.pork equals the cap, `plantedAtSec` within the last 180 s, no NaN.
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
  - Missing `farm` → `{ plots: 2 × { crop: null, plantedAtSec: 0 }, fertilizer: 0, barn: 0, hasFarmhand: false }`. Missing `pantry` → all 0.
  - Each station: missing `readyMarketUnits` → 0; `cooking` without `marketUnits` → 0.
  - Validate: plots length 2..9; crop is an `IngredientId` or null; `plantedAtSec` finite ≥ 0; fertilizer/barn integer 0..tiers; `hasFarmhand` boolean; pantry has every ingredient, finite, ≥ 0; `marketUnits`/`readyMarketUnits` finite ≥ 0. Anything else → false (save rejected).

- [ ] **Step 1: Write failing tests:**
  - `round-trips farm and pantry`
  - `migrates a pre-farm save mid-cook`: build a v1 save JSON without `farm`/`pantry`, with moo-ping `cooking: { customerId, remainingSec }`. Expect it to load with defaults and `marketUnits` 0.
  - `rejects a bad farm`: 10 plots → null; crop `'durian'` → null; pantry.pork −1 → null.
- [ ] **Step 2: Run** `npx vitest run tests/core/save.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Build test saves with the existing `checksum` helper, the same way the visitor migration tests do.
- [ ] **Step 4: Run** the same tests. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): migrate saves to the farm`

---

### Task 6: Bot farms; sim flag; retune balance

**Files:**
- Modify: `src/core/bot.ts`, `tools/sim.ts`, `src/core/data.ts` (farm numbers), `tests/core/balance.test.ts`

**Interfaces:**
- `runBot(opts: { …existing; farmEverySec?: number })`. Default `0` = no farm. Every `farmEverySec`: harvest ripe plots, then plant each empty plot with the ingredient whose `demand − pantry` is largest. Demand = units per minute the open stations' recipes use at the current customer rate.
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

### Task 7: Ingredient pixel art

**Files:**
- Modify: `src/art/pixels.ts`
- Test: `tests/art/pixels.test.ts`

**Interfaces:**
- Produces: `INGREDIENT: Record<IngredientId, Sprite>` (12×12, same style as `DISH`), `SPROUT: Sprite` and `SEEDLING: Sprite` (generic growth stages), `PLOT_SOIL: Sprite`, `ICON.farm` (hotbar icon). Growth stages *(my call)*: progress < 0.34 → `SPROUT`, < 1 → `SEEDLING`, ripe → `INGREDIENT[crop]`. This saves drawing 24 stage sprites.

- [ ] **Step 1: Write failing test:** `every ingredient has a 12×12 sprite using only palette keys` (reuse the existing palette-key check helper in `tests/art/pixels.test.ts`).
- [ ] **Step 2: Run** `npx vitest run tests/art/pixels.test.ts`. Expected: FAIL.
- [ ] **Step 3: Draw** the sprites. Add palette keys if needed.
- [ ] **Step 4: Run** the test, then open `npm run dev` → `sprites.html` and look at the sprites. Expected: PASS, and icons are readable at scale 3.
- [ ] **Step 5: Commit** `feat(art): ingredient and crop sprites`

---

### Task 8: Farm screen

**Files:**
- Create: `src/ui/panels/FarmPanel.tsx`
- Modify: `src/ui/store.ts` (`Tab` += `'farm'`), `src/ui/Hud.tsx` (`TABS.farm = { icon: ICON.farm, label: 'tabFarm', skin: 'garden' }`, 4th `TabButton`), `src/ui/hud.css` (hotbar `repeat(4, …)` at lines 127 and 401; `.garden` skin; plot grid), `src/ui/i18n.ts`, `src/app/feedback.ts` (`Cue` += `'harvest'`, mapped from the `harvested` event), `src/platform/sound.ts` (harvest cue)
- Test: `tests/app/feedback.test.ts`

**Layout** (full-height sheet, garden skin):
```
[ pantry strip: 8 icons with count/cap; a red count when 0 ]
[ 3×3 plots: empty → "+" | growing → stage sprite + bar | ripe → bouncing icon | locked → lock + price ]
[ crop picker sheet (on an empty-plot tap): 8 rows: icon, name, grow time, yield ]
[ upgrades list: fertilizer, barn, farmhand: same row look as UpgradesPanel ]
```
- Plots read `plotProgress`/`isRipe` each render. The panel re-renders off `version` (bumped each frame already). Tap a ripe plot → `act((s) => harvest(s, i))` + a "+N" float. Tap the next locked plot → `actCue('buy', buyPlot)`.
- `data-tut="tab-farm"` (via TabButton) and `data-tut="plot-0"` on the first plot.
- i18n keys (TH / EN): `tabFarm` ฟาร์ม/Farm, `pantry` คลังวัตถุดิบ/Pantry, `plant` ปลูก/Plant, `harvest` เก็บ/Harvest, `fertilizer` ปุ๋ย/Fertilizer, `fertilizerDesc` ผลผลิตต่อแปลง/Yield per plot, `barn` ยุ้งฉาง/Barn, `barnDesc` เก็บวัตถุดิบได้มากขึ้น/Holds more stock, `farmhand` คนงานฟาร์ม/Farmhand, `farmhandDesc` เก็บและปลูกให้อัตโนมัติ/Harvests and replants for you, `buyPlot` ซื้อแปลง/Buy plot, `market` ตลาด/Market, plus `ing_<id>` names for all 8 ingredients.

- [ ] **Step 1: Write failing test** in `tests/app/feedback.test.ts`: `maps harvested to the harvest cue`.
- [ ] **Step 2: Run** `npx vitest run tests/app/feedback.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the panel, tab, CSS, strings and cue.
- [ ] **Step 4: Verify.** `npm test` and `npm run build` pass. Then `npm run dev` in Chrome at 390×844: open the farm tab, plant pork, use the dev panel to skip time, harvest, and check that the pantry count rises. The shop keeps selling behind the panel; the hotbar fits 4 tabs + move.
- [ ] **Step 5: Commit** `feat(ui): farm screen`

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

- New last step `{ id: 'farm', dish: FIRST, need: () => null, waiting: () => false, done: (s) => s.farm.plots.some((p) => p.crop !== null) || Object.values(s.pantry).some((n) => n > 0), targets: [{ dom: 'plot-0' }, { dom: 'tab-farm' }] }`.
- Strings: `tutFarm`: TH `ร้านเริ่มใช้วัตถุดิบแล้ว ไปปลูกหมูที่ฟาร์ม`, EN `Dishes now use ingredients: plant pork on the farm`.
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
- In Chrome at 390×844, the spec's end-to-end list: plant → harvest → pantry; serve with/without stock; the farm tab while the shop keeps selling; prestige keeps plots; reload keeps everything; an old save loads.
