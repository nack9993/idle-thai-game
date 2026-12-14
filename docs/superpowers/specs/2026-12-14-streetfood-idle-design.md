# เกม Idle ร้านสตรีทฟู้ดไทย (iOS + Android): Design + Plan

## Context
อยากทำเกม idle ร้านอาหารลง iOS + Android เพื่อขายจริง หาเงินจาก ads + IAP
- ธีม: สตรีทฟู้ดไทย เริ่มจากรถเข็นหมูปิ้ง แล้วโตเป็นภัตตาคาร ตลาดแรก TH/SEA
- ทีม: ทำคนเดียว ไม่มี artist ถนัด web/TS ไม่เคยใช้ game engine
- Stack ที่เลือก: **PixiJS + Capacitor (TS)** เพราะใช้ skill web เดิมได้ ออก MVP เร็วสุด
- สำเร็จ = soft launch ลง store ได้ คนเล่นต่อถึงวันที่ 1 และวันที่ 7 (D1/D7) และ rewarded ad ทำเงินได้
- Anti-goal: content เยอะแต่ core loop ไม่สนุก, ใส่ ads จนน่ารำคาญ, ข้อมูลเซฟหาย

## Approaches (ที่เทียบแล้ว)
- **A. PixiJS + Capacitor** ← เลือกอันนี้: TS ล้วน, AdMob/RevenueCat มี plugin, iterate ใน browser เร็ว แต่ perf บน Android รุ่นต่ำด้อยกว่า และ mediation จำกัด
- B. Unity: ระบบ ads/IAP ดีสุด แต่ต้องเรียน C# + editor ใหม่ทั้งหมด ช้าไป 2-3 เท่า
- C. Cocos Creator: ใช้ TS แต่ต้องเรียน editor และ plugin ads ไม่แน่น
- แผนสำรอง: logic เกมเป็น TS ล้วนไม่ผูก Pixi ถ้าทำเงินได้จริงย้าย engine ทีหลังได้

## Game design (ผมกำหนดเอง แก้ได้)
**Core loop:** ลูกค้าเดินมาเข้าคิว → สั่งเมนูจากซุ้มที่ปลดล็อกแล้ว → ทำอาหาร (ตอนแรกแตะเอง) → เสิร์ฟ → ได้เงิน → อัปเกรด → ได้เงินเร็วขึ้น
- **ซุ้ม/เมนู:** หมูปิ้ง → ส้มตำ → ผัดไทย → ก๋วยเตี๋ยว → ชาไทย → ... แต่ละซุ้มมี level (เงินต่อจาน), speed, milestone x2 ที่ lv 25/50/100
- **จ้างพนักงาน = idle:** แม่ครัวทำอาหารเอง, เด็กเสิร์ฟเสิร์ฟเอง, ผู้จัดการทำให้มี offline earnings
- **Upgrade ทั่วไป:** ที่นั่ง/คิวยาวขึ้น, ป้ายร้าน/โปรโมต (ลูกค้ามาถี่ขึ้น), ลูกค้า VIP/ทิป
- **Prestige = ย้ายทำเล:** ซอยหน้าบ้าน → ตลาดนัด → ตึกแถว → เยาวราช → ห้าง ย้ายต้องจ่าย "ค่าเซ้ง" เป็นเงินสด (ต้องเลือกระหว่างอัปเกรดกับเก็บเงิน) ย้ายแล้วรีเซ็ตเงิน แต่ได้ "ดาวรีวิว" เป็นตัวคูณถาวร
- **Offline earnings:** ฟรี 2 ชม., อัปเกรดเพิ่มเพดานได้, ดูโฆษณา rewarded ได้ x2
- **Monetization:**
  - Rewarded ads: x2 offline, boost x2 รายได้ 4 ชม., เงินด่วน, เร่งความเร็ว
  - IAP: ลบโฆษณา/VIP (ได้ reward โดยไม่ต้องดูโฆษณา), แพ็คเพชร, starter pack
  - MVP ไม่มี interstitial
- **ภาษา:** TH + EN

**Art (solo):** 2D flat มุมเฉียงนิดๆ (pseudo-iso), สีสด outline หนา
- ไอคอนอาหาร/ซุ้ม: gen ด้วย AI จาก prompt template เดียวกันทั้งชุด แล้ว cleanup ให้ style ตรงกัน หรือซื้อ asset pack มาเติม
- ตัวละคร: chibi ไม่มี frame animation ใช้ tween (เด้ง/เอียง) แทน ประหยัดงานมาก
- Juice: ตัวเลขเงินลอยขึ้น, particle, เสียง "กริ๊ง"

## Architecture
โปรเจกต์ใหม่ที่ `~/streetfood-idle` (ชื่อเกมยังไม่ตั้ง)

```
src/
  core/       pure TS simulation ไม่ import Pixi: state, tick(dt), economy formulas, offline calc, prestige
  data/       JSON config: dishes, stations, locations, upgrade curves (ปรับ balance โดยไม่ต้องแก้โค้ด)
  render/     PixiJS v8: shop scene, customer/staff sprites, tweens, floating numbers
  ui/         DOM overlay ด้วย Preact: upgrade panel, shop, settings (ใช้ skill web ตรงๆ)
  platform/   interface + mock สำหรับ web + Capacitor impl: ads, iap, analytics, storage, haptics
  main.ts
tools/sim.ts  bot จำลองเล่น N ชม. → พ่น CSV progression curve ไว้ดู balance
```
- **Big numbers:** `break_infinity.js` (Decimal)
- **Fixed-step loop:** core เดิน tick ละ 100ms, render interpolate
- **Save:** Capacitor Preferences (JSON + version + checksum), autosave ทุก 10 วินาที + ตอน `appStateChange` → background
- **กันโกงเวลา:** offline คิดจาก wall-clock ไม่เกินเพดาน ถ้าเวลาย้อนหลัง (ผลต่างติดลบ) ให้ได้ 0 ใน MVP ยังไม่มี server time
- **Plugins:**
  - `@capacitor-community/admob` (AdMob + UMP consent)
  - `@revenuecat/purchases-capacitor`
  - `@capacitor-firebase/analytics` + crashlytics + remote-config (ปรับ balance และ ad cooldown จาก remote)
  - `@capacitor/preferences`, `@capacitor/haptics`, `@capacitor/app`
- **Build:** Vite → `npx cap sync` → Xcode / Android Studio

## Milestones
1. **Core sim + tests:** state, ซุ้ม, ลูกค้า, upgrade, staff, offline, prestige (Vitest) + `tools/sim.ts`
2. **Playable ใน browser:** 1 ทำเล 5 เมนู, Pixi scene + Preact HUD, placeholder art
3. **Feel:** juice, เสียง, tutorial 3 ขั้น, ปรับ balance ให้ 10 นาทีแรกสนุก
4. **Mobile:** Capacitor iOS/Android, save/restore, safe area, ทดสอบ perf บน Android รุ่นต่ำ
5. **Monetization + analytics:** AdMob rewarded + consent, RevenueCat IAP, Firebase events (tutorial_done, ad_watched, iap, prestige)
6. **Content + art:** 3 ทำเล ~15 เมนู, art จริง, TH/EN
7. **Soft launch:** TestFlight + Play internal test → เปิดจริงใน TH/PH แล้วดู D1/D7, ARPDAU

## ต้องเตรียม (ฝั่ง user)
- Apple Developer ($99/ปี), Google Play Console ($25), Mac + Xcode, Android มือถือรุ่นต่ำไว้ทดสอบ
- บัญชี AdMob, RevenueCat, Firebase project
- Privacy policy URL (AdMob/ATT ต้องมี)

## Verification
- `vitest`: สูตร economy, offline (รวมกรณีเวลาย้อนหลัง/เกินเพดาน), prestige, save migrate
- `tools/sim.ts`: ดู curve ว่าปลดเมนูใหม่ได้ทุก 2-5 นาทีในชั่วโมงแรก และ prestige ครั้งแรกเกิดราว 1-2 ชม.
- รัน `vite dev` เล่นใน browser พร้อม mock ads/IAP
- เครื่องจริง: iOS + Android ใช้ AdMob test IDs, RevenueCat sandbox, เช็ก FPS ≥ 50 บน Android รุ่นต่ำ
- Kill app → เปิดใหม่: เซฟไม่หาย และได้ offline earnings ถูกต้อง

## ขั้นต่อไปหลัง approve
ใช้ superpowers:writing-plans แตก milestone 1-2 เป็น task ย่อย แล้วเริ่ม scaffold
