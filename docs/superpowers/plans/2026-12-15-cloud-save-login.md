# Login + Cloud Save Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players stay guests by default. They can link an Apple or Google account so their save is kept in Firestore and moves across devices. When the local and cloud saves disagree, the player picks one.

**Architecture:** The pure decision logic (`src/app/saveSync.ts`) and the throttled uploader (`src/app/cloudSync.ts`) depend only on small interfaces (`CloudBackend`, `AuthPort`), so tests use in-memory fakes. Firebase lives only in `src/platform/firebase.ts` and `src/platform/firestoreBackend.ts`. Native sign-in uses `@capacitor-firebase/authentication` with `skipNativeAuth: true` and passes the credential to the web SDK, so Firestore always runs through the JS SDK. The local save stays the source of truth while playing.

**Tech Stack:** TypeScript, Preact signals, Vitest, `firebase` (JS SDK v11+), `@capacitor-firebase/authentication`, Capacitor 9.

**Spec:** `docs/superpowers/specs/2026-12-15-cloud-save-login-design.md`

## Global Constraints
- Guests must play exactly as today. No login gate, and no network needed to play.
- Firestore doc path `saves/{uid}`, fields `{ blob: string, v: number, lifetimeEarned: string, savedAt: number, device: string }`.
- Rules: read and write only when `request.auth.uid == uid`; `blob.size() < 200000`.
- Upload triggers: app hidden, every 120 s of play, after prestige, after link/sign-in. Never on the 10 s autosave.
- The losing save is written to `sfi.save.replaced` (`REPLACED_KEY`).
- Recommend the save with the higher `lifetimeEarned`.
- Config comes only from `VITE_FIREBASE_*` env vars. Never read `.env`, only write `.env.example`.
- All new UI copy goes through `src/ui/i18n.ts` with both `th` and `en`.
- Code comments and commits in English. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus
1. **No Firebase config (dev/tests/CI):** `initFirebase()` returns `null`, and the game boots and plays exactly as now with no Account row errors. Test in Task 4.
2. **Offline at launch while signed in:** the cloud fetch rejects or times out (5 s), the game loads the local save, and no picker shows. Test in Task 5 (`bootSync`).
3. **Cloud blob is corrupt or from a newer save version:** `deserialize` returns null, so it is treated as missing and the local save is kept, never overwritten by garbage. Test in Task 1.
4. **Push fails mid-play:** the error is swallowed, `pending` stays true, and the next trigger retries. Test in Task 3.
5. **Linking an account already used on another device (`credential-already-in-use`):** switch to that uid, then run resolve. It must not upload the local save over that account's cloud save before the player picks. Test in Task 5.

## Merge note: farm (`feat/farm`)
`feat/farm` adds `farm` (plots, pens, barn, compost, farmhand) and `pantry` to `GameState`. The farm survives prestige; the pantry resets to 0. `CURRENT_SAVE_VERSION` stays 1, and old saves migrate. When the two branches merge:
- **Recommend:** `resolve()` compares only `lifetimeEarned`. Farm progress should count too, so a save with a much bigger farm is not offered as the loser. One option is a tie-break or weighted score from plot count and upgrade tiers, next to `lifetimeEarned`.
- **`isFresh()`:** a save that has bought plots or farm upgrades is not fresh, even if `lifetimeEarned` is under 100.
- **`SaveSummary` / picker:** consider showing the farm (e.g. plot count) so the player can tell the two saves apart.
- **Tests:** add `resolve` cases where the farm decides the outcome, and check that a cloud blob from a pre-farm build migrates.
- Spec: `docs/superpowers/specs/2026-12-15-farm-ingredients-design.md` ("Cloud-save note") on `feat/farm`.

---

### Task 1: `resolve()` decides which save wins

**Files:**
- Create: `src/app/saveSync.ts`
- Test: `tests/app/saveSync.test.ts`

**Interfaces:**
- Consumes: `deserialize(raw): GameState | null`, `serialize(s)`, from `src/core/save.ts`.
- Produces:
  - `type SaveSummary = { locationIndex: number; stars: number; cash: Decimal; lifetimeEarned: Decimal; savedAt: number }`
  - `type Resolution = { kind: 'keep' } | { kind: 'useLocal' } | { kind: 'useCloud' } | { kind: 'ask'; local: SaveSummary; cloud: SaveSummary; recommend: 'local' | 'cloud' }`
  - `resolve(localRaw: string | null, cloudRaw: string | null): Resolution`
  - `summarize(raw: string): SaveSummary | null`
  - `isFresh(s: GameState): boolean`: `stars === 0 && locationIndex === 0 && lifetimeEarned.lt(100)` (my call; the spec said "tutorial not done and lifetimeEarned ≈ 0". The tutorial flag lives in another key, so it is left out).

Meaning of each kind:
- `keep`: nothing to do.
- `useLocal`: push local up.
- `useCloud`: load cloud locally.
- `ask`: show the picker.

- [ ] **Step 1: Write failing tests** (build raw saves with `serialize(createInitialState(t, seed))` and then mutate fields):
  - `resolve(null, null)` → `keep`
  - local valid, cloud `null` → `useLocal`
  - local `null`, cloud valid → `useCloud`
  - cloud `'garbage'` → `useLocal`; local `'garbage'` with valid cloud → `useCloud`
  - identical raw strings → `keep`
  - local fresh, cloud progressed → `useCloud`; local progressed, cloud fresh → `useLocal`
  - both progressed, different → `ask` with `recommend: 'cloud'` when cloud `lifetimeEarned` is higher, and `'local'` when local is higher
  - equal `lifetimeEarned` → recommend the later `savedAt`
- [ ] **Step 2:** `npx vitest run tests/app/saveSync.test.ts` → FAIL (module missing)
- [ ] **Step 3:** Implement in `src/app/saveSync.ts`.
- [ ] **Step 4:** Rerun → PASS
- [ ] **Step 5:** Commit `feat(save): decide between local and cloud saves`

### Task 2: `GameController.replaceState`

**Files:**
- Modify: `src/app/controller.ts`
- Test: `tests/app/controller.test.ts` (append a `describe('replaceState')`)

**Interfaces:**
- Produces:
  - `export const REPLACED_KEY = 'sfi.save.replaced'`
  - `async replaceState(raw: string): Promise<boolean>`: deserialize. If invalid, return false and change nothing. Otherwise write the current serialized save to `REPLACED_KEY`, set state, reset `accumulator`/`sinceSave`, and run `applyOffline(state, now())` so cloud time away still counts. Then `save()` and return true.
  - `serialized(): string`: `serialize(this.state)`, for uploading without touching `lastSavedAt`.
  - `async backupReplaced(raw: string): Promise<void>`: writes `raw` to `REPLACED_KEY` (used when the player keeps local over cloud).

- [ ] **Step 1: Failing tests:**
  - After `replaceState(otherRaw)`, `c.state.stars` equals the other save's value, and `store.get(REPLACED_KEY)` deserializes to the old state.
  - `replaceState('bad')` returns `false`, state is unchanged, and `REPLACED_KEY` is unset.
- [ ] **Step 2:** `npx vitest run tests/app/controller.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit `feat(save): swap in another save and keep the old one`

### Task 3: `CloudSync`, the throttled uploader

**Files:**
- Create: `src/app/cloudSync.ts`
- Test: `tests/app/cloudSync.test.ts`

**Interfaces:**
- Produces:
  - `interface CloudDoc { blob: string; v: number; lifetimeEarned: string; savedAt: number; device: string }`
  - `interface CloudBackend { fetch(uid: string): Promise<CloudDoc | null>; push(uid: string, doc: CloudDoc): Promise<void> }`
  - `createMemoryBackend(): CloudBackend & { docs: Map<string, CloudDoc> }`
  - `toDoc(raw: string, device: string): CloudDoc` (reads `v`, `lifetimeEarned` and `lastSavedAt` from the raw save)
  - `class CloudSync { constructor(backend: CloudBackend, getRaw: () => string, device: string, now: () => number); uid: string | null; lastSyncedAt: number | null; pending: boolean; tick(dtSec: number): void; flush(): Promise<boolean>; markDirty(): void }`
  - `export const CLOUD_PUSH_SEC = 120`

How it behaves:
- `tick` adds up time and calls `flush()` once `CLOUD_PUSH_SEC` is reached.
- `flush` with `uid` null does nothing and returns false. Otherwise it pushes `toDoc(getRaw())`. On success it sets `lastSyncedAt` and `pending = false`. On error it swallows the error, sets `pending = true` and returns false.
- Only one push runs at a time. A flush during a push is merged into one follow-up push.

- [ ] **Step 1: Failing tests:**
  - No uid → `flush()` false, backend empty.
  - With uid: `tick(119)` does not push; `tick(1)` pushes once and `docs.get(uid).blob === getRaw()`.
  - A backend whose `push` rejects → `flush()` resolves false and `pending === true`. A later flush with a working backend clears `pending`.
  - Two concurrent `flush()` calls → at most 2 pushes, and the last pushed blob is the latest `getRaw()`.
  - `toDoc` gets `savedAt` from `lastSavedAt`.
- [ ] **Step 2:** `npx vitest run tests/app/cloudSync.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit `feat(save): throttled cloud uploader`

### Task 4: Firebase platform layer + rules

**Files:**
- Create:
  - `src/platform/firebase.ts`
  - `src/platform/firestoreBackend.ts`
  - `firestore.rules`
  - `firebase.json` (emulators: auth 9099, firestore 8080)
  - `.env.example`
- Modify: `package.json` (deps `firebase`, `@capacitor-firebase/authentication`; devDep `@firebase/rules-unit-testing`; script `"test:rules": "firebase emulators:exec --only firestore 'vitest run --dir tests-rules'"`)
- Test:
  - `tests/platform/firebase.test.ts` (no config → null)
  - `tests-rules/firestore.rules.test.ts` (emulator only, outside the default `tests/**` include)

**Interfaces:**
- Produces:
  - `type Provider = 'apple' | 'google'`
  - `interface Account { uid: string; anonymous: boolean; provider: Provider | null; email: string | null }`
  - `interface AuthPort { current(): Account | null; onChange(cb: (a: Account | null) => void): () => void; signInAnon(): Promise<Account>; link(p: Provider): Promise<{ account: Account; switched: boolean }>; signOut(): Promise<Account> }`
  - `initFirebase(env = import.meta.env): { auth: AuthPort; backend: CloudBackend } | null`: null when `VITE_FIREBASE_API_KEY` or `VITE_FIREBASE_PROJECT_ID` is missing. Connect to the emulators when `VITE_FIREBASE_EMULATOR === '1'`.

Provider steps:
- `link(p)`: on native, call `FirebaseAuthentication.signInWithApple/Google({ skipNativeAuth: true })` and build an `OAuthProvider('apple.com')` or `GoogleAuthProvider` credential from the result. On web, use `linkWithPopup`. Then `linkWithCredential(currentUser, cred)`. On `auth/credential-already-in-use`, take `OAuthProvider.credentialFromError` → `signInWithCredential` → `switched: true`.
- `signOut()`: sign out, then `signInAnon()`.

`firestoreBackend` maps `fetch`/`push` to `getDoc`/`setDoc` on `doc(db, 'saves', uid)`.

- [ ] **Step 1:** `npm i firebase @capacitor-firebase/authentication && npm i -D @firebase/rules-unit-testing firebase-tools`
- [ ] **Step 2: Failing test:** `initFirebase({})` returns `null` and does not throw.
- [ ] **Step 3:** Implement both modules. Write `firestore.rules` from the Global Constraints, plus `firebase.json` and `.env.example`, where every `VITE_FIREBASE_*` key is blank (`API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `APP_ID`, `EMULATOR`).
- [ ] **Step 4: Rules test** (`tests-rules/firestore.rules.test.ts`): owner can read and write `saves/u1`; uid `u2` is denied both; an unauthenticated user is denied; a 200001-char blob is denied.
- [ ] **Step 5:** `npm test` → PASS. `npm run test:rules` → PASS (needs Java; if Java is missing, report that and skip).
- [ ] **Step 6:** `npm run build` passes.
- [ ] **Step 7:** Commit `feat(platform): Firebase auth and Firestore save backend`

### Task 5: `bootSync` and the link flow (app logic)

**Files:**
- Create: `src/app/accountFlow.ts`
- Test: `tests/app/accountFlow.test.ts`

**Interfaces:**
- Consumes: `resolve` (Task 1), `GameController.replaceState`/`serialized` (Task 2), `CloudSync`, `CloudBackend` (Task 3), `AuthPort` (Task 4).
- Produces:
  - `export const CLOUD_FETCH_TIMEOUT_MS = 5000`
  - `type SyncDeps = { auth: AuthPort; backend: CloudBackend; controller: GameController; sync: CloudSync }`
  - `type SyncOutcome = { resolution: Resolution; cloudBlob: string | null }` (the UI needs `cloudBlob` to call `choose`)
  - `async reconcile(deps: SyncDeps): Promise<SyncOutcome>`. It sets `sync.uid`, fetches with the timeout, then acts on the resolution:
    - fetch error or timeout → treat as `keep` and push nothing
    - `useLocal` → `sync.flush()`
    - `useCloud` → `controller.replaceState(cloud.blob)`
    - `ask` → act on nothing; return it for the UI
  - `async choose(which: 'local' | 'cloud', deps: SyncDeps, cloudBlob: string): Promise<void>`: `cloud` → `replaceState` then flush; `local` → `controller.backupReplaced(cloudBlob)`, then flush.
  - `async linkAccount(p: Provider, deps: SyncDeps): Promise<SyncOutcome>`: `auth.link(p)`. If not `switched`, flush (same uid, so local is already this account's save) and return `{ resolution: {kind:'keep'}, cloudBlob: null }`. If `switched`, return `reconcile(deps)`.

- [ ] **Step 1: Failing tests** with a fake `AuthPort` and `createMemoryBackend()`:
  - A backend whose `fetch` never resolves → `reconcile` resolves with `resolution.kind === 'keep'` after the timeout (fake timers), and the backend stays empty.
  - A backend whose fetch rejects → `keep`, no push.
  - Cloud progressed, local fresh → state becomes cloud and `REPLACED_KEY` holds the old local.
  - Both progressed → `resolution.kind === 'ask'`, `cloudBlob` equals the cloud doc blob, and the backend doc is unchanged.
  - `linkAccount` with `switched: true` and that uid's cloud progressed → `resolution.kind === 'ask'`. The cloud doc is **not** overwritten (Review Focus 5).
  - `choose('local')` → the cloud doc now equals local, and `REPLACED_KEY` holds the old cloud blob.
- [ ] **Step 2:** `npx vitest run tests/app/accountFlow.test.ts` → FAIL
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS
- [ ] **Step 5:** Commit `feat(save): reconcile and link flows for cloud save`

### Task 6: UI: Account row, SavePickModal, boot wiring

**Files:**
- Create: `src/ui/SavePickModal.tsx`
- Modify:
  - `src/ui/store.ts`: signals `account: Signal<Account | null>`, `savePick: Signal<Extract<Resolution,{kind:'ask'}> & { cloudBlob: string } | null>`, `lastSync: Signal<number | null>`
  - `src/ui/Home.tsx`: Account row in `Settings`, and pull the receipt body out of `Receipt` into `ReceiptPaper({ summary })` for reuse
  - `src/ui/i18n.ts`
  - `src/main.ts`
  - `src/ui/LocationMap.tsx:109`: call `cloud.markDirty(); void cloud.flush()` after a successful prestige, through a store hook `onPrestige`
- Test: manual (below); logic is already covered by Tasks 1–5.

i18n keys (th / en):

| key | th | en |
|---|---|---|
| `account` | บัญชี | Account |
| `guest` | ผู้เล่นทั่วไป | Guest |
| `linkApple` | ผูกบัญชี Apple | Link Apple |
| `linkGoogle` | ผูกบัญชี Google | Link Google |
| `signOut` | ออกจากระบบ | Sign out |
| `lastSync` | ซิงก์ล่าสุด | Last synced |
| `pickSave` | เลือก save ที่จะใช้ | Choose a save |
| `thisDevice` | ในเครื่องนี้ | This device |
| `cloud` | บน cloud | Cloud |
| `recommended` | แนะนำ | Recommended |
| `linkFailed` | ผูกบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง | Couldn't link. Try again. |

Boot wiring in `main.ts`, after `controller.load()`:
- `const fb = initFirebase()`. If null, skip all cloud code.
- Else create `CloudSync(fb.backend, () => controller.serialized(), navigator.userAgent.slice(0, 60), Date.now)`.
- `fb.auth.current() ?? await fb.auth.signInAnon()` (catch → stay offline), then `reconcile`. If `ask`, set `savePick` from the outcome (`{ ...resolution, cloudBlob }`). After `signOut()`, set `sync.uid` to the new anonymous uid and keep the local save.
- Call `sync.tick(dt)` in the ticker, and `void sync.flush()` in the `document.hidden` branch.

- [ ] **Step 1:** Implement the store signals, i18n, `ReceiptPaper` extraction (Home must look the same), the Account row and `SavePickModal`. In the modal, pressing a receipt calls `choose` and then clears `savePick`. The modal has no close button: the player must choose.
- [ ] **Step 2:** `npm run build` → no errors. `npm test` → all pass.
- [ ] **Step 3: Manual check with emulators:** `npx firebase emulators:start` and `VITE_FIREBASE_EMULATOR=1` + demo project id. Then `npm run dev` in Chrome at 390×844:
  - Fresh profile: plays, and the Settings Account row shows "ผู้เล่นทั่วไป".
  - Link Google (emulator fake account) → the Emulator UI shows `saves/{uid}`.
  - Second Chrome profile: play 1 min, link the same fake account → picker with 2 receipts, and "แนะนำ" on the richer one.
  - Pick each side in turn: the HUD shows the chosen save, and `localStorage['sfi.save.replaced']` holds the other one.
  - DevTools offline → play 2 min → no console errors. Go back online → hide the tab → the doc updates.
  - Without any `VITE_FIREBASE_*` → no Account row, and the game plays as before.
- [ ] **Step 4:** Commit `feat(ui): account settings and save picker`

### Task 7: iOS native setup (blocked on the user's Firebase project)

**Files:**
- Add: `ios/App/App/GoogleService-Info.plist` (from the user; check `.gitignore` covers it if the user wants it private)
- Modify:
  - `capacitor.config.ts`: `plugins: { FirebaseAuthentication: { skipNativeAuth: true, providers: ['apple.com', 'google.com'] } }`
  - `ios/App/App/Info.plist`: Google `REVERSED_CLIENT_ID` URL scheme
  - Xcode: add the Sign in with Apple capability

- [ ] **Step 1:** Ask the user for the Firebase project (Anonymous, Apple and Google providers on) and the plist. Note that Sign in with Apple on a device needs the paid Apple Developer account.
- [ ] **Step 2:** `npm run cap:sync` succeeds.
- [ ] **Step 3: Device check:** anonymous → link Apple → delete app → reinstall → link Apple → picker or auto-load brings the save back.
- [ ] **Step 4:** Commit `chore(ios): Firebase auth native setup`. Update the README status table (M4 row) and the save note.
