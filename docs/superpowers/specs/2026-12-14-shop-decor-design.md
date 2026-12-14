# Shop decor upgrades

## Intent
The Upgrades tab was three bare numbers (seats / promo / tips) with nothing to see in the scene. Turn it into
shop decor: each item is bought in tiers, gives a stat, and changes how the stall looks.

## Decisions (user)
- One tab: the old upgrades become decor items (ids kept: `seats`, `promo`, `tips`) plus a new `shade`.
- Tiers 1–3 per item; price and stat rise per tier and the art changes every tier.
- Decor resets when the shop moves location, like upgrades did.

## Items
| id | Item | Stat (total at tier) | T1 / T2 / T3 | Art T1 → T3 |
|---|---|---|---|---|
| `seats` | Stools / folding table | extra queue seats | +2 / +4 / +7 | 2 stools → table + stools → 2 table sets |
| `promo` | Flags / light sign | spawn-rate × | 1.5 / 2.5 / 6 | bunting on roof sign → + light box → neon sign |
| `tips` | Plants, lights, shrine | profit × | 1.25 / 1.6 / 3 | 2 potted plants → + string lights → + spirit house |
| `shade` | Parasols + fan | patience +sec | 15 / 30 / 60 | parasol → big parasol + fan → 2 big parasols + fan |

Max values match the old caps (7 seats, promo ×6, tips ×3). Prices: seats 50/2k/60k, promo 100/20k/5M,
tips 200/40k/10M, shade 150/4k/100k. Tier 3 of promo/tips is priced for later locations. Bot pacing (minutes per
location) 84/125/150/185 vs 84/135/135/182 before decor.

## Approach
- Core: `UpgradeDef.tiers: { cost, value }[]`; `upgrades[id]` is the tier 0..3. `tierValue()` feeds
  `seatCapacity`, `spawnIntervalSec`, `globalMultiplier` and the new `patienceSec()` (replaces `PATIENCE_SEC`).
- Saves: additive, version stays 1. A save with no `upgrades.shade` is pre-decor: old levels map to tiers by
  threshold (seats 1–2→1, 3–5→2, 6+→3; promo/tips 1–4→1, 5–11→2, 12+→3) and `shade = 0`.
- Art: `src/art/decor.ts` (same palette/outline as the rest).
- Render: `src/render/decor.ts` is pure placement. Street pieces stand on the far sidewalk behind the cart, the
  strip the queue never uses, back to front by depth; cart pieces (bunting, string lights, fan) hang on the cart.
  The light box, neon, string lights and shrine add pools to the night lightmap; the scene rebakes it when a
  tier changes.
- UI: Upgrades tab becomes "ตกแต่ง / Decor"; each row shows the next tier's art, tier pips and "now → next".
