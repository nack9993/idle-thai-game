# Rimtang

เกม idle ร้านสตรีทฟู้ดไทยสำหรับ iOS + Android เริ่มจากรถเข็นหมูปิ้งในซอย แล้วขยายเป็นร้านใหญ่
ทำเพื่อขายจริง หาเงินจาก rewarded ads + IAP ตลาดแรกคือไทย/SEA

- Design: [`docs/superpowers/specs/2026-12-14-streetfood-idle-design.md`](docs/superpowers/specs/2026-12-14-streetfood-idle-design.md)
- Plan M1–M2: [`docs/superpowers/plans/2026-12-14-core-sim-and-browser-playable.md`](docs/superpowers/plans/2026-12-14-core-sim-and-browser-playable.md)

## สถานะ

| Milestone | สถานะ |
|---|---|
| 1. Core sim + tests | ✅ เสร็จ |
| 2. เล่นได้ใน browser (ภาพ placeholder) | ✅ เสร็จ |
| 3. Feel: juice, เสียง, tutorial | ⏳ |
| 4. Capacitor iOS/Android | 🟡 iOS รันได้แล้ว, เหลือ Preferences/Android |
| 5. Ads (AdMob), IAP (RevenueCat), analytics (Firebase) | ⏳ |
| 6. ภาพจริง, 3 ทำเล ~15 เมนู, TH/EN | ⏳ |
| 7. Soft launch TH/PH | ⏳ |

Branch `feat/core-sim-browser` มี 10 commit
- Test ผ่าน 64 ตัว, `tsc` ไม่มี error, `vite build` ผ่าน
- เล่นจริงใน Chrome ที่จอ 390×844 แล้ว
- ยังรอ code review ทั้ง branch

## เริ่มเล่น

```bash
npm install
npm run dev        # เปิด URL ที่ Vite พิมพ์ (ปกติ http://localhost:5173)
```

- ใช้ Chrome DevTools → device toolbar (`Cmd+Shift+M`) → iPhone 390×844 เพราะเกมออกแบบเป็นจอแนวตั้ง
- เริ่มเกมใหม่: พิมพ์ `localStorage.removeItem('sfi.save')` ใน Console แล้ว reload ทันที เพราะตอน reload เกมจะเซฟทับ

| คำสั่ง | ทำอะไร |
|---|---|
| `npm run dev` | dev server |
| `npm test` | Vitest ทั้งหมด |
| `npm run build` | typecheck + build ลง `dist/` |
| `npm run sim -- --hours 2 --taps 2 [--seed N]` | bot จำลองการเล่น พิมพ์เวลาที่เปิดแต่ละเมนูและเวลาที่ย้ายทำเลได้ แล้วเขียน `sim-out.csv` |

## ลงเครื่อง iPhone

ใช้ Capacitor 9 (Xcode project อยู่ใน `ios/`, bundle id `com.rimtang.game`)

```bash
npm run ios        # build → cap sync ios → เปิด Xcode
npm run ios:release  # เหมือนกัน แต่ใช้โฆษณาจริง สำหรับส่ง App Store เท่านั้น (build อื่นเป็น test ad)
npm run cap:sync   # build + copy ไป native อย่างเดียว (หลังแก้ code web)
```

- ครั้งแรก: Xcode → target **App** → Signing & Capabilities → เลือก Team (Apple ID)
- เสียบ iPhone → เลือกเครื่องด้านบน → ▶︎ Run
- Apple ID ฟรี: แอปหมดอายุทุก 7 วัน, ครั้งแรกต้องกด trust ที่ Settings → General → VPN & Device Management
- ล็อกจอแนวตั้ง, save ยังเป็น localStorage ใน WebView (M4 จะย้ายไป Capacitor Preferences)

## วิธีเล่น (ตอนนี้)

- แตะเมนูบนรถเข็นเพื่อทำอาหาร พอขึ้น ✓ แตะอีกครั้งเพื่อเสิร์ฟ แล้วได้เงิน
- **ร้าน:** เปิดเมนูใหม่ / อัปเลเวล
  - เลเวลเพิ่มเงินต่อจาน
  - Lv 25 ทำอาหารเร็วขึ้น ×2
  - Lv 50 และ 100 ได้เงิน ×2
- **พนักงาน:**
  - แม่ครัว (รายซุ้ม): ทำอาหารเอง
  - เด็กเสิร์ฟ: เสิร์ฟเอง
  - ผู้จัดการ: ร้านทำเงินตอนออฟไลน์ สูงสุด 2 ชม.
- **อัปเกรด:**
  - ที่นั่ง: คิวยาวขึ้น
  - ป้ายโปรโมต: ลูกค้ามาถี่ขึ้น
  - บริการดี: ทิป +10%
- **ย้ายทำเล (prestige):** ปุ่ม 🚚 เปิดแผนที่ทำเล ย้ายได้เมื่อมีเงินสดพอจ่ายค่าเซ้งทำเลถัดไป
  - ค่าเซ้ง: ตลาดนัด ฿40M · ตึกแถว ฿3B · เยาวราช ฿25B · ห้าง ฿250B
  - sim (แตะ 2 ครั้ง/วิ): อยู่แต่ละทำเลราว 1.3 → 2 → 2.5 → 3.5 ชม.
  - เงิน ร้าน และพนักงานเริ่มใหม่ แต่ได้ดาวรีวิวถาวร (+10% ต่อดาว)
  - ทำเล: ซอยหน้าบ้าน → ตลาดนัด → ตึกแถว → เยาวราช → ห้าง

## Stack และโครงสร้าง

Vite 8 · TypeScript 7 (strict) · PixiJS 8 · Preact 11 + @preact/signals · break_infinity.js · Vitest 5 · tsx

```
src/core/      simulation แบบ pure TS ไม่ import Pixi/DOM (มี test บังคับ)
  data.ts        ตารางเมนู ทำเล อัปเกรด = ปุ่มปรับ balance ทั้งหมด
  economy.ts     สูตรราคา/กำไร/ความเร็ว
  tick.ts        ลูกค้า → ทำอาหาร → เสิร์ฟ (fixed step 0.1s, ใช้ seed เดิมได้ผลเดิม)
  actions.ts     ซื้อ, แตะ, prestige
  offline.ts     รายได้ออฟไลน์ + prestige
  save.ts        save มี version + checksum
  bot.ts         bot ปรับ balance
src/app/       GameController: loop, autosave ทุก 10s, โหลดเซฟ + เงินออฟไลน์
src/platform/  storage interface (ตอนนี้ localStorage → M4 เปลี่ยนเป็น Capacitor Preferences)
src/art/       sprite pixel art แบบ string map (ใช้ร่วมกันทั้ง Pixi และ HUD)
src/render/    ฉาก Pixi: ซอย + รถเข็น วาดเป็น pixel art ด้วย code ล้วน
src/ui/        HUD/เมนู Preact, i18n TH/EN, formatCash
tools/sim.ts   CLI ของ bot
```

## Balance ตอนนี้

ผลจาก bot ที่แตะ 2 ครั้ง/วินาที (seed 1–3):

| | เป้าใน spec | ผลจริง |
|---|---|---|
| เปิดเมนูใหม่ | ทุก 2–5 นาที | 2.0 / 4.6 / 8.7 / 13.3 นาที |
| ย้ายทำเลครั้งแรก | 1–2 ชม. | 65–72 นาที |

- `tests/core/balance.test.ts` เช็กเป้าพวกนี้ ถ้าแก้ `data.ts` แล้วหลุดเป้า test จะแดง
- ราคาเปิดเมนู: ส้มตำ 120 · ผัดไทย 700 · ก๋วยเตี๋ยว 5,000 · ชาไทย 25,000
- เป้าย้ายทำเล: 1e8 · 1e10 · 1e12 · 1e14

## เปลี่ยนจาก plan เดิม

- **ลูกค้ามาเร็วขึ้นตามจำนวนเมนูที่เปิด:** bot เจอว่าแบบเดิมเปิดเมนูใหม่แล้วรายได้ลด เพราะลูกค้าไปสั่งเมนูใหม่ที่กำไรต่ำกว่า ตอนนี้แต่ละเมนูมีลูกค้าของตัวเอง เปิดเมนูใหม่จึงได้เงินเพิ่มเสมอ
- **ดาวคิดเทียบกับเป้าของทำเลนั้น:** ถึงเป้าพอดีได้ 10 ดาว เกินเป้า 4 เท่าได้ 20 ดาว สูตรเดิมจะให้ 100 ดาวตอนย้ายครั้งแรก ซึ่งแรงเกิน
- **เปิดแท็บกลับมาได้เงินช่วงที่ซ่อน:** browser หยุดเกมตอนแท็บซ่อน พอกลับมาจะคิดช่วงนั้นเป็นรายได้ออฟไลน์ (ต้องมีผู้จัดการ)
- **Library เป็น major ล่าสุดทั้งหมด** ไม่ได้ใช้ version ตาม plan

ทุกการตัดสินใจและเหตุผลอยู่ใน ledger `.superpowers/sdd/…/progress.md` (git-ignored)

## ยังไม่ได้ทดสอบ / ข้อควรรู้

- ยังไม่ได้ลองซ่อนแท็บจริง 2 นาทีใน browser ส่วนที่จำกัด 50 step ต่อ frame มี unit test ครอบไว้
- Save มี checksum ไว้จับไฟล์เสีย ไม่ได้กันโกง ระบบกันโกงเวลาด้วย server time มาทีหลัง
- ยังไม่มี ads, IAP, เสียง, tutorial (มีแค่ hint บรรทัดเดียว) และภาพจริง

## ต้องเตรียมก่อน M4–M5 (ฝั่งเจ้าของ)

- Apple Developer ($99/ปี), Google Play Console ($25), Xcode, มือถือ Android รุ่นต่ำไว้ทดสอบ
- บัญชี AdMob, RevenueCat, Firebase
- Privacy policy URL (AdMob/ATT ต้องมี)
