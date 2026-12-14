# Random events: visitors

## Intent
The loop is cook → serve → upgrade with nothing random to break the pace. Add random events that give short
boosts, built so a rewarded ad can later gate the claim (AdMob is on the roadmap). For now the boost is free.

## Decisions (user)
- Purpose: get ready for rewarded ads.
- Style (A): a special visitor appears beside the cart; the player taps it and chooses to claim a boost.
  Ignored, it leaves. Rejected (B): events that fire on their own with a banner. They interrupt play, and an ad
  would only buy an extension.

## Approaches
- **A. Tap-to-claim visitor (picked).** Opt-in, never interrupts; the claim button becomes "watch ad" later
  with no game change. Costs 4 sprites and one modal.
- **B. Auto event + banner.** Boost applies by itself; ad only extends it. Less ad value, interrupts play.
- Always-on HUD boost button: not random, so not what was asked.

## Visitors and boosts (my calls)

| Visitor | Boost | Effect |
|---|---|---|
| Food reviewer (camera) | `income` | income ×2 for 120 s |
| Tour guide (flag) | `rush` | customers come ×2 as often for 120 s |
| Neighbour auntie | `speed` | cooking ×2 as fast for 120 s |
| Delivery rider | `cash` | instant cash ≈ 5 min of current income |

- First visitor 180 s after som-tam (2nd dish) is unlocked, the tutorial's last step, so no clash with it.
  Then one every 180–360 s. A visitor stays 20 s.
- One visitor at a time. Different timed boosts stack; the same kind again resets its timer.
- Offline: boosts run in real time, so `applyOffline` clears boosts and the visitor first. Offline earnings
  are unchanged.
- Prestige clears boosts and the visitor and starts a fresh timer.
- Own seed `eventSeed`, so `rngSeed` (which dish customers order) is untouched.
- Ad seam: `src/platform/rewards.ts` `requestReward(): Promise<boolean>`, resolves `true` for now.
- Balance bot does not claim boosts by default; `--boosts` flag claims all.

## Approach
- **Core** `src/core/boosts.ts`: data, visitor timer, claim, boost countdown, cash amount (shares the
  capacity/demand math with `offlineIncomePerSec`). New `GameState` fields `visitor`, `visitorTimerSec`,
  `boosts`, `eventSeed`; new events `visitorArrived`, `visitorLeft`, `boostClaimed`, `boostEnded`.
  Effects hook into `globalMultiplier`, `spawnIntervalSec` and a state-aware `cookSecFor`.
  Save stays v1; missing fields migrate to defaults.
- **Render**: visitor walks in, stands by the cart with a bobbing "!", tap opens the modal, walks off on leave.
- **UI**: `VisitorModal.tsx` (like `UnlockModal`), active boost chips with countdown under the money bar,
  TH/EN strings, dev panel "spawn visitor" per kind.
- **Feel**: cues `visitor` and `boost` with sounds.

## Tests
- `tests/core/boosts.test.ts`: no visitor before som-tam; appears within interval; leaves after 20 s; claim
  applies effect and schedules next; timers end with `boostEnded`; `rngSeed` sequence unchanged.
- Economy multipliers per boost; offline ignores and clears boosts; save migration and rejection; prestige
  clears; feedback cues; core purity.

## Verification
- `npm test`, `npm run build`, `npm run sim` output unchanged without `--boosts`.
- Browser 390×844: spawn each visitor from the dev panel, claim, watch the chip and the effect, let one leave,
  reload mid-boost, check TH/EN.
