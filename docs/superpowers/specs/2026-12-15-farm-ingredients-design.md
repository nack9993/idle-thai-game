# Farm + ingredients design


## Context
Rimtang today: tap a station → cook → serve → cash. Cooking needs nothing. The user wants **more to do**: a farm where the player plants and harvests ingredients, and from now on every dish needs ingredients per cook.

Decisions from the user:
- Goal: more things to do / decide (not a daily-return timer, not lore only).
- Out of stock → **buy from the market, at a higher cost**. The shop never stops selling.
- Farm = **plots the player taps to plant and harvest** (a farmhand helper later).
- Farm look = a **top-down pixel farm scene** (like cozy farming games): grass field, dirt plots, pens with **animals that walk around**. Approved mockup: https://claude.ai/artifact/C23tY4GVxEk8QCi1cCr64g
- Animals come from **pens**, not the soil: pig pen (pork), chicken coop (poultry), shrimp pond (seafood). Plant plots grow rice, flour, herb, fruit, tea.
- **~8 shared ingredients** used across all 25 dishes.
- Farm is its **own screen** (new hotbar tab); the shop keeps running behind it.
- Farm **persists across prestige** (plots + farm upgrades); the pantry (stock) resets.
- Balance: **a player who doesn't farm earns ~30% less per dish**; a farming player earns about what the game pays today. Farm is the main path → the whole game must be retuned.

## Approaches
- **A. Pantry + recipes, market fills the gap at serve** — picked. Each dish has a recipe (units per cook). Cook start takes units from the pantry; any missing unit is "bought from the market" and its cost is taken from that dish's payout at serve. No softlock at ฿0 (cost comes out of earnings, never paid up front).
- B. Pay the market up front at cook start — dropped: at ฿0 the opening minutes can't cook.
- C. Farm as a pure % bonus with no recipes — dropped: loses "each menu uses ingredients", which is what was asked.

## Design

### Ingredients (8)
`IngredientId = 'pork' | 'poultry' | 'seafood' | 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'`
TH: หมู, ไก่/ไข่, อาหารทะเล, ข้าว, แป้ง/เส้น, ผักสมุนไพร, ผลไม้, ชา/นม

### Recipes (units per dish; per DishId, in `src/core/data.ts`)
Units per slot stay similar across locations (slot balance is shared): slot 1 ≈ 1–2, slots 2–5 ≈ 2–3.

| Slot | soi | talad-nat | tuek-thaew | yaowarat | hang |
|---|---|---|---|---|---|
| 1 | หมูปิ้ง: หมู1 | ลูกชิ้นปิ้ง: หมู1 | ข้าวมันไก่: ข้าว1 ไก่1 | ขนมจีบ: หมู1 แป้ง1 | ข้าวซอย: แป้ง1 ไก่1 ผัก1 |
| 2 | ส้มตำ: ผัก1 ผลไม้1 | ไก่ทอด: ไก่1 แป้ง1 | ข้าวขาหมู: ข้าว1 หมู1 | เป็ดย่าง: ไก่1 ข้าว1 | มัสมั่น: ไก่1 ผลไม้1 ผัก1 |
| 3 | ผัดไทย: แป้ง1 ไก่1 ผัก1 | หอยทอด: ทะเล1 ไก่1 | กะเพรา: ข้าว1 หมู1 ผัก1 | ก๋วยจั๊บ: แป้ง1 หมู1 | ปูผัดผงกะหรี่: ทะเล1 ไก่1 ข้าว1 |
| 4 | ก๋วยเตี๋ยว: แป้ง1 หมู1 ผัก1 | โรตี: แป้ง1 ไก่1 ผลไม้1 | ต้มยำกุ้ง: ทะเล1 ผัก2 | ข้าวหมูแดง: ข้าว1 หมู1 ผัก1 | ข้าวเหนียวมะม่วง: ข้าว1 ผลไม้2 |
| 5 | ชาไทย: ชา2 | น้ำแตงโมปั่น: ผลไม้2 | โอเลี้ยง: ชา2 | บัวลอย: แป้ง1 ผลไม้1 | ชาไทยปั่น: ชา2 |

(Recipes are content; the user can tweak this table.)

### Market price
- `MARKET_SHARE = 0.3`. Missing units cost `payout × MARKET_SHARE × missing / recipeUnits`, where payout = `profitPerDish × globalMultiplier`. All from the market → 70% payout; all from the pantry → 100%.
- Price follows the dish, so the farm counts the same at every level and location.
- Serve FX shows the net amount; when market was used, a small "ตลาด −฿X" tag.

### Core rules (`src/core/`)
- `StationState.cooking` and the ready dish carry `marketUnits` (units bought at cook start). `serve()` pays `payout × (1 − MARKET_SHARE × marketUnits / recipeUnits)`.
- `startCooking()` takes recipe units from the pantry, counting the shortfall as `marketUnits`. Same for chef auto-cook and player tap.
- Offline (`applyOffline`): estimate dishes cooked = steady income / mean payout × seconds; take those dishes' units from the pantry by the recipe mix of open stations, then charge the rest at market. The farm keeps growing offline (plot timers use `worldTimeSec`, which offline already advances); harvest only happens offline with a farmhand.
- `steadyIncomePerSec` (used by offline and the cash boost) takes the market cost into account for what the pantry can't cover.

### Farm state (persists across prestige)
```ts
type AnimalId = 'pork' | 'poultry' | 'seafood'
type PlantId  = 'rice' | 'flour' | 'herb' | 'fruit' | 'tea'
interface Plot { crop: PlantId | null; plantedAtSec: number }   // worldTimeSec
interface Pen  { startedAtSec: number | null }                  // null = empty pen
GameState.farm = { plots: Plot[]; pens: Record<AnimalId, Pen>; fertilizer: number; barn: number; hasFarmhand: boolean }
GameState.pantry: Record<IngredientId, number>    // reset on prestige
```
- Exactly 3 pens, one per animal, open from the start, not buyable *(my call)*. A pen works like a plot: start it ("ให้อาหาร"), wait `growSec`, collect `yield`.
- Crop defs (`CROPS` in data.ts): `growSec`, `yield`. Fast crops (ผัก, ผลไม้) ~30–60 s with a small yield; slow ones (หมู, ไก่, ทะเล) a few minutes with a big yield. Exact numbers come from the sim.
- Planting is free; the choice is **what** to plant and **when** to come back. A ripe crop waits (does not rot) — keep it friendly.
- Pantry has a cap per ingredient (`barn` tier raises it); a harvest over the cap is clipped.
- Farm upgrades (paid in cash): **more plots** (start 2, up to 9), **fertilizer** tiers (yield ×), **barn** tiers (pantry cap), **farmhand** (auto-harvest + replant the same crop, also offline). Costs grow like decor's tier tables; tuned by the sim.
- `prestige()` keeps `farm`, resets `pantry` to empty.

### Actions
`plant(s, plotIdx, crop: PlantId)`, `harvest(s, plotIdx)`, `startPen(s, animal)`, `collectPen(s, animal)`, `harvestAll(s)`, `buyPlot(s)`, `buyFarmUpgrade(s, id)`, `hireFarmhand(s)`. New event: `harvested` (from a plot or a pen).

### UI (matches the approved mockup)
- Hotbar: a 4th tab **ฟาร์ม**. It swaps the Pixi stage from the shop scene to a **farm scene**. The sim keeps ticking, so the shop keeps selling.
- **Farm scene** (`src/render/farmScene.ts`, PixiJS, same pixel scale and day/night tint as the shop):
  - checkered grass, trees and flowers
  - top row of 3 pens (pig pen, shrimp pond, chicken coop) with fences and water
  - a dirt field with 3×3 round plot holes
  - a bottom row of world objects: barn (ยุ้งฉาง), compost heap (กองปุ๋ย), and a "hiring" sign that becomes the farmhand once hired
- **Plots:** empty hole "+", sprout → seedling, then a ripe crop that bobs. Locked plots: the next one has a wooden price sign stuck in it, the rest are faded holes. Tap ripe = harvest with a "+N" float. Tap empty = plant the selected seed. Tap the price sign = buy the plot.
- **Pens:** 2 pigs / 3 chickens / 3 shrimp **walk around inside the pen**. Each one picks a new spot, walks there (step bob, faces its direction), idles, or pecks. Shrimp swim. Animals grow from small to adult with progress. Ripe = a product bubble bobs over the pen. Tap to collect. Empty pen shows "ให้อาหาร" / "ปล่อยลูกกุ้ง". Movement is visual only (no sim state), off under reduced motion.
- **Preact overlay** (`src/ui/FarmHud.tsx`) over the farm scene:
  - cash bar
  - a wooden pantry board with 8 counts: red when a used ingredient is 0, gold when full
  - a seed bar of 5 plant seeds with the selected one highlighted, plus a label showing name, grow time and yield
  - "เก็บหมด (n)" when 2+ things are ripe
  - an upgrade popover when the barn, compost or sign is tapped
- Stations panel (`StationsPanel.tsx`): each station row shows its recipe icons with have/need; red when short ("ขาด → ซื้อตลาด").
- Serve float: net amount, plus a "ตลาด −฿X" line when the market was used.
- Pixel art (code-drawn, `src/art/farm.ts`): 8 ingredient icons; plant ripe sprites ×5; sprout and seedling; side-view pig, chicken, shrimp; tree, barn, compost, sign, farmhand; plot hole; pen floors and fences.
- i18n TH/EN for all new strings (`src/ui/i18n.ts`).
- Tutorial: one new step after the existing steps: "ร้านเริ่มใช้วัตถุดิบ → ไปฟาร์ม → ปลูก/เลี้ยง" (`src/app/tutorial.ts`).

### Save
`CURRENT_SAVE_VERSION` stays 1 with a migration like `migrateVisitors`: missing `farm` → 2 empty plots, tiers 0; missing `pantry` → all 0; cooking/ready without `marketUnits` → 0. Validate everything (bad data → null, same as now).

### Balance
- Target: a bot that farms on a reasonable cadence (harvests every ~2–3 min while playing) keeps the current per-location times (~1.3 → 2 → 2.5 → 3.5 h). A no-farm bot earns ~70% income (so runs ~40% slower). *(my call)* The reference farming bot farms by hand every ~150 s and may also buy the farmhand as a normal option.
- Retune scope *(my call)*: change farm numbers first (crop yields, upgrade prices, caps). Touch existing station/lease/decor numbers only if the farming bot misses the targets by >15%.
- Farm upgrade prices *(my call)*: each tier's table price × the current location's `profitMultiplier`, so they stay a real choice at every location even though bought tiers persist.
- `src/core/bot.ts` gets a farming policy (plant whatever recipe mix needs, harvest when ripe at a set cadence, buy farm upgrades as options). `tools/sim.ts` gets `--farm-every <sec>` (0 = no farm).
- `tests/core/balance.test.ts`: update the targets for the farming bot; add a no-farm check (slower but finishes).

### Cloud-save note
`feat/cloud-save-login` compares saves with `lifetimeEarned`. When the two branches merge, farm progress (it survives prestige) should count too. This doesn't block the farm work. Note it in that branch's plan.

### Non-goals
Rotting / weather / pests, selling crops for cash, buying extra pens, animals roaming outside their pens, per-location ingredient sets, farm visuals in the shop scene.

### Left to the builder
Crop grow times/yields, farm upgrade price tables and pantry caps (by the sim); pixel art details; exact farm screen layout within the sketch above.

## Critical files
- `src/core/types.ts`, `data.ts` (INGREDIENTS, RECIPES, CROPS, farm tiers, MARKET_SHARE), `tick.ts` (startCooking/serve), `economy.ts` (payout, steady income), `offline.ts`, `actions.ts` (farm actions, prestige keeps farm), `state.ts`, `save.ts` (migration)
- New `src/core/farm.ts` (pure: growth stage, ripe, harvest, pantry ops)
- `src/core/bot.ts`, `tools/sim.ts`, `tests/core/balance.test.ts`
- `src/app/controller.ts` (expose farm actions), `src/main.ts` (scene swap), new `src/render/farmScene.ts` + `src/render/critters.ts`, new `src/ui/FarmHud.tsx`, `src/ui/Hud.tsx`, `hud.css`, `StationsPanel.tsx`, `i18n.ts`, `src/app/tutorial.ts`, `src/render/serveFx.ts`, `src/art/farm.ts` (sprites)
- `docs/game-overview.md` (add the farm section)

## Execution
1. `git checkout main && git checkout -b feat/farm` (cloud-save branch stays as is).
2. Write this design to `docs/superpowers/specs/2026-12-15-farm-ingredients-design.md`, commit.
3. superpowers:writing-plans → TDD, in order: core types/data → farm.ts → cooking/serve/market → offline → save migration → actions/prestige → bot/sim retune → art → farm scene + overlay, hotbar, station recipes → tutorial → docs.

## Verification
- `npm test`: new unit tests for farm.ts (grow/ripe/harvest/cap), startCooking pantry draw + marketUnits, serve payout (0 / partial / full market), offline pantry draw, save migration of old saves, prestige keeps farm and clears pantry, purity test still passes.
- `npm run sim -- --hours 4 --taps 2 --farm-every 150` vs `--farm-every 0`: farming times ≈ current, no-farm ~40% slower. Balance test green.
- `npm run build` (tsc strict).
- `npm run dev` in Chrome at 390×844: plant → wait → harvest → pantry counts up; feed a pen → animals walk and grow → collect; cook a dish with stock (full payout) and without (ตลาด tag, lower payout); farm tab while the shop keeps selling; prestige keeps plots; reload keeps everything; old save loads.
