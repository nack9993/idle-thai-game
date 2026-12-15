# Login + cloud save

## Intent
Rimtang keeps its save only in `localStorage` (`sfi.save`, `src/app/controller.ts`). A player who changes or loses their phone loses everything. The user asked for "a login system". It is there so saves survive across devices, not to gate the game: guests still play as they do now. The user picked **Firebase** (the spec already plans to use Firebase for analytics and remote-config). When the save on the device and the one in the cloud differ, **the player chooses**.

## Approaches (decided)
- **A. Firebase Auth + Firestore**: picked. One vendor already in the spec, no server to run, works on iOS, Android and web.
- B. Game Center / Play Games saved games: dropped, because saves cannot move between iOS and Android.
- C. Supabase: dropped, because it adds a vendor and gains nothing over A.

## Design
**Identity**
- On first launch, sign in anonymously in the background. No UI shows.
- Settings (`src/ui/Home.tsx` `Settings`) gets a row "บัญชี / Account":
  - Guest: buttons "ผูกบัญชี Apple" (iOS and web) and "ผูกบัญชี Google".
  - Linked: shows provider and email, a "ซิงก์ล่าสุด hh:mm" line, and "ออกจากระบบ".
- Link with `linkWithCredential` onto the anonymous uid, so the uid and its cloud save stay the same.
- If the credential already belongs to another uid (`credential-already-in-use`), sign in to that uid and run conflict resolution.
- Sign out returns to a fresh anonymous user. The local save stays as it is.

**Storage**
- Firestore doc `saves/{uid}` = `{ blob: serialize(state), v, lifetimeEarned: string, savedAt: number, device: string }`.
- Security rules: read and write only when `request.auth.uid == uid`, and blob size < 200KB.
- Upload is throttled, not on every 10 s autosave:
  - when the app goes to background (where `main.ts:113` already saves)
  - every 2 min while playing
  - right after prestige and after a link
- The local save stays the source of truth while playing. Cloud writes go through a mirror store wrapped around `KeyValueStore`, and failures are swallowed with a retry next time, so offline play never breaks.

**Conflict resolution** (on launch when signed in, and after a link or sign-in)
- Fetch the cloud doc and compare it with the local save:
  - Either one missing or brand-new (tutorial not done and `lifetimeEarned` ≈ 0): take the other one silently.
  - Synced base: after every successful upload, and whenever it adopts a cloud save, the device stores `sfi.cloud.base = {uid, sum}` with `sum = checksum(blob)`. If the cloud doc for the same uid still has that checksum, the local save descends from it (offline time changes `lastSavedAt`, so the raw strings never match): upload local without asking. A different checksum means another device uploaded since: fall through to the rules here.
  - Base invalidation: the base is cleared on reset, on a fresh start from a missing or corrupt save, before any save swap (`replaceState`) and when the player keeps local over cloud; a fresh local save never counts as descending, and a push whose sync was re-armed (arm epoch) or paused mid-upload records no base; reconcile waits (bounded) for an in-flight push before reading the cloud.
  - Reset is account-wide: the old save goes to `sfi.save.replaced`; if the sync is armed (cloud read, no picker open) the fresh game is pushed at once and becomes the base; otherwise the reset stays local and the next reconcile's rules apply.
  - Otherwise: modal **SavePickModal** with 2 receipts (reuse the Home receipt look): "ในเครื่องนี้" and "บน cloud". Each shows location, stars, cash and date. Mark "แนะนำ" on the one with the higher `lifetimeEarned`.
- The save that loses is kept in `sfi.save.replaced`, the same pattern as `CORRUPT_KEY`, so nothing is lost silently.
- The choice reloads the controller state (new `GameController.replaceState(raw)`) and then uploads.

**Non-goals**: leaderboards, IAP ownership, anti-cheat or server-time validation, email/password login, merging two saves.

## Files
- `src/platform/firebase.ts` (new): init, auth wrapper (anonymous, link Apple/Google, sign out, `onUser`). Native uses `@capacitor-firebase/authentication`, web uses the JS SDK.
- `src/platform/cloudSave.ts` (new): `fetchCloud(uid)`, `pushCloud(uid, raw)`, throttle.
- `src/app/saveSync.ts` (new, pure + unit tested): `resolve(local, cloud) → 'useLocal' | 'useCloud' | 'ask'`. It uses `deserialize` and `checksum` from `src/core/save.ts`.
- `src/app/controller.ts`: add `replaceState(raw)` and a `replaced` backup key.
- `src/main.ts`: start auth, run resolve before Home shows, add upload hooks.
- `src/ui/Home.tsx` Settings: Account row. `src/ui/SavePickModal.tsx` (new). `src/ui/i18n.ts`: TH/EN strings.
- `firestore.rules` (new), `.env.example` with `VITE_FIREBASE_*` (do not read `.env`).
- iOS: add `GoogleService-Info.plist`, Sign in with Apple capability, and URL scheme for Google; then `cap sync`.
- Step 1 of execution: write this design to `docs/superpowers/specs/2026-12-15-cloud-save-login-design.md` and commit it, then go through superpowers:writing-plans → TDD.

## Needs from the user (blocking for device test only)
- Firebase project + iOS/web app config. Enable Anonymous, Apple and Google providers.
- Apple Developer paid account for Sign in with Apple on a device (free Apple ID cannot do it). Until then, test with Google + web.

## Verification
- `npm test`: unit tests for `resolve()` covering all branches (missing, fresh, equal, local newer, cloud richer), `replaceState`, and the throttle (fake timers).
- `npm run build` passes `tsc`.
- Firebase Emulator Suite (auth + firestore) + `npm run dev` in Chrome at 390×844:
  - Play as guest, then link Google, and check that the doc appears.
  - In a second browser profile, play 1 min, link the same account, and check that the picker shows with the right receipts.
  - Pick each side and check that `sfi.save.replaced` holds the other one.
  - Turn off the network, play, and check there are no errors and it syncs later.
- Rules test with `@firebase/rules-unit-testing`: another uid cannot read or write.
- iPhone via `npm run ios`: anonymous → link Apple → reinstall app → sign in → save comes back.
