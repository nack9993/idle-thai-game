# Day/Night cycle + day counter

## Intent
Give the street a sense of time passing: the scene darkens into night and back, and the HUD shows how many days the shop has been open.

## Decisions (user)
- Visual only: no effect on spawn rate, profit, offline income or balance.
- 1 in-game day = 10 real minutes (`DAY_SEC = 600`); a new save starts at 06:00.
- The day counter includes offline time and never resets (kept across prestige/move).

## Approach
`GameState.worldTimeSec` (sim seconds since save creation) advances in `tick()` and by the full,
uncapped offline gap in `applyOffline()` (income stays capped). Day number, hour and darkness are
pure functions in `src/core/daytime.ts`. Rejected: deriving from a creation timestamp (breaks core
determinism, jumps with device clock edits).

- Darkness: 0 for 07–17, 1 for 19–05, smoothstep ramps at dusk/dawn.
- Render: a baked night lightmap (`src/render/lightmap.ts`), one texel per art pixel, rebuilt on resize and faded
  in by darkness. Deep violet night (alpha 0.7) with warm tungsten pools around the lanterns, counter, roof sign,
  the road in front of the cart and the far-side banners. Light is posterized into 4 hard bands with a thin Bayer
  fringe at band edges (pixel-art cel lighting, not an airbrush gradient); warmth only in the core, so the
  penumbra stays violet instead of turning muddy. Bulb filaments and the flickering glow sit above the tint.
  Customers stand above the tint and are lit one by one: a multiply tint from the light where they stand (same
  shade curve as the lightmap) plus a warm rim light one art pixel thick on the edges facing the cart
  (`src/render/rimLight.ts`). Order bubbles stay full-bright.
  Darkness eases so a jump back from offline fades instead of snapping (`src/render/nightLook.ts`).
- HUD: sun/moon badge `วันที่ N · hh:mm` (10-minute steps) under the stars.
- Saves: additive field; legacy saves load with `worldTimeSec = 0`, negative/non-finite rejected. Save version stays 1.
