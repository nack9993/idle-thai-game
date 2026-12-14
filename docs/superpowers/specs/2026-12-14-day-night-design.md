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
- Render: deep-blue overlay above the street (max alpha 0.55), lantern glow moved above it and boosted
  up to 3x at night; darkness eases so a jump back from offline fades instead of snapping (`src/render/nightLook.ts`).
- HUD: sun/moon badge `วันที่ N · hh:mm` (10-minute steps) under the stars.
- Saves: additive field; legacy saves load with `worldTimeSec = 0`, negative/non-finite rejected. Save version stays 1.
