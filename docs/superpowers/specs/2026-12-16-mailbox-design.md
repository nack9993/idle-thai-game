# กล่องจดหมายในเกม (Mailbox)

## Context

ตอนนี้บอกข่าวผู้เล่นได้ทางเดียวคือออกแอปเวอร์ชันใหม่ อยากมีกล่องจดหมายเหมือนเกมอื่น ไว้ประกาศ event และอัปเดต พร้อมแนบของขวัญ

**ตกลงแล้ว**
- ส่งถึงทุกคนเหมือนกัน เขียนเป็นไฟล์ในโปรเจกต์ ส่งด้วย deploy Firebase Hosting
- รอบแรกแนบเงินได้ คิดเป็น "รายได้ร้าน N ชั่วโมง"
- อนาคตจะมี Inventory และไอเท็ม boost → รูปแบบของขวัญต้องเพิ่มชนิดได้

**ไม่ทำรอบนี้:** Inventory, ระบบ event, จดหมายรายคน, push notification, ปุ่มลบจดหมาย, popup เด้งเอง (มีแค่จุดแดง)

## วิธีที่เลือก

| วิธี | ผล |
|---|---|
| **JSON บน Firebase Hosting (เลือก)** | มี test ก่อนส่ง มีประวัติใน git อ่านได้โดยไม่ต้อง login |
| Firestore + Console | ส่งจากมือถือได้ แต่ไม่มีอะไรตรวจก่อนถึงผู้เล่น และต้องเพิ่ม rules |
| ฝังในแอป | ต้องออกเวอร์ชันใหม่ทุกครั้ง ไม่ตรงเป้า |

## รูปแบบจดหมาย: `site/mail.json`

```json
{ "v": 1, "mails": [{
  "id": "2026-12-welcome",
  "kind": "update",
  "from": "2026-12-20T00:00:00+07:00",
  "until": "2027-01-20T00:00:00+07:00",
  "title": { "th": "…", "en": "…" },
  "body": { "th": "…", "en": "…" },
  "gifts": [{ "type": "cash", "hours": 1 }]
}] }
```

- `kind`: `event` | `update`. `until` และ `gifts` ไม่ใส่ก็ได้. ห้ามใช้ `id` ซ้ำหรือแก้หลังส่ง
- เนื้อความเป็น plain text ขึ้นบรรทัดใหม่ได้ ไม่ render HTML
- อนาคต: เพิ่ม `{ "type": "item", "item": "…", "count": 1 }`

## พฤติกรรม

- ใต้แถบเงินมีกล่องของขวัญ (`art-src/hud/gift-box.jpeg`, เปิดร้านของพิเศษ) คู่กับตู้จดหมาย (`art-src/hud/mailbox.webp`) วางบนถนนไม่มีกรอบ 1 art px = 1.5 CSS px ซ่อนระหว่าง tutorial
- กล่องของขวัญเรืองแสงจนกว่าจะเปิดร้านครั้งแรก (จำต่อเครื่อง)
- ตู้เรืองแสงเมื่อมีฉบับที่ยังไม่อ่าน หรือมีของขวัญยังไม่รับ
- รายการเรียงใหม่→เก่า แตะแล้วเปิดอ่านในกล่องเดิม มีปุ่มกลับ
- รับของได้ครั้งเดียวต่อฉบับ รับทั้งฉบับพร้อมกัน แล้ว save ทันที. ฉบับที่รับแล้วยังอ่านได้จนหมดอายุ
- รายได้ร้านเป็น 0: ปุ่มรับถูกปิด บอกให้เปิดขายก่อน ของยังไม่หาย
- เจอ gift ชนิดที่ไม่รู้จัก: ขึ้น "อัปเดตแอปเพื่อรับ" และไม่นับว่ารับ
- โหลดตอนเปิดเกม, ตอนกลับเข้าแอปถ้าเกิน 30 นาที และตอนเปิดกล่อง. ไม่บล็อก boot. Offline ใช้ฉบับล่าสุดที่ cache ไว้
- "เริ่มใหม่" ทำให้รับซ้ำได้ ยอมรับได้ เพราะจ่ายตามรายได้ร้านใหม่ซึ่งน้อยมาก

## ขั้นตอน

0. **Branch + spec:** แตก `feat/mailbox` จาก `feat/monetization`. ย้ายเนื้อหานี้เป็น `docs/superpowers/specs/2026-12-16-mailbox-design.md`
1. **Mockup ก่อน แล้วหยุดรอ OK:** HTML กดได้ ใช้หน้าตาเกม (palette ใน `hud.css`, Chakra Petch + Jersey 10). มีปุ่ม+จุดแดง, รายการ, อ่านจดหมาย, รับของ, กล่องว่าง. ใส่ร่างข้อความฉบับแรกให้ตรวจด้วย
2. **Core (TDD):**
   - `src/core/types.ts`, `state.ts`: เพิ่ม `mail: { read: string[]; claimed: string[] }` ใน `GameState`
   - `src/core/save.ts`: `migrateMail` แบบเดียวกับ `migratePerks`; save เก่าได้ค่าว่าง. ไม่ขยับ `CURRENT_SAVE_VERSION`
   - `src/core/mail.ts` ใหม่: type `Mail`/`Gift`, `claimStatus`, `claimMail`, `markRead`. จ่ายเงินผ่าน `grantTimeWarp`/`timeWarpCash` ใน `src/core/perks.ts`
3. **โหลดจดหมาย (TDD):**
   - `src/app/mailbox.ts` ใหม่: `createMailbox(deps)` แบบเดียวกับ `createShop`. parse (ข้ามฉบับที่เสีย ไม่ทิ้งทั้งไฟล์), กรอง `from`/`until`, cache ที่ `sfi.mail.cache`, นับที่ยังค้าง. อ่าน state ใหม่ทุกครั้ง เพราะ cloud save สลับ state ได้
   - `src/platform/mail.ts` ใหม่: `fetch` มี timeout 5 วิ. ใน `npm run dev` อ่าน `site/mail.json` ในเครื่อง ใช้ดูก่อนส่งได้
   - `firebase.json`: header ของ `/mail.json` เป็น `Access-Control-Allow-Origin: *` (แอป iOS เป็นคนละ origin) และ `Cache-Control: max-age=300`
4. **UI:**
   - `src/ui/Mailbox.tsx` ใหม่: `MailButton`, `Mailbox` ตามโครง `GiftShop.tsx` (`usePresence`, `PixelIcon`, `feedback`)
   - `Hud.tsx`: `MailButton` คู่กับ `GiftButton` (รูปใหม่) และ mount กล่อง. ปุ่มจดหมายต้องขึ้นแม้ `shop` เป็น null
   - `store.ts`: `mailOpen` + `mailbox`; ใส่ `mailOpen` ใน `screenClear()` และ `goHome()`
   - `main.ts`: โหลดหลัง boot และใน `visibilitychange`
   - `i18n.ts` (th+en), `tools/streetBtns.ts` ตัดรูปเป็น `src/assets/hud/{giftBox,mailbox}{,Lit,Glow}.png`, ไอคอนซองในรายการใน `src/art/pixels.ts`, style ใน `hud.css`
   - `analytics.ts`: `mail_open`, `mail_claim` ส่งแค่ `id` ของจดหมาย
5. **ส่งจดหมาย:**
   - `tests/app/mailFile.test.ts`: ตรวจ `site/mail.json` แบบเข้ม — id ไม่ซ้ำ, มี th+en ครบ, วันที่ถูก, `hours` 1–24
   - script `mail:send`: รัน test นี้ ผ่านแล้วค่อย `firebase deploy --only hosting --project rimtang-4b823` (deploy ทั้ง `site/`)
   - วิธีเขียนและส่งสั้นๆ ใน `docs/mailbox.md`
   - เช็กว่า `site/privacy.html` ครอบคลุมการโหลดไฟล์จาก Firebase Hosting (IP) แล้ว ถ้ายังให้เติม

## Verification

- `npm test` และ `npm run build` ผ่าน. test ครอบคลุม: รับซ้ำไม่ได้, รายได้ 0, gift ไม่รู้จัก, หมดอายุ/ยังไม่ถึงวัน, JSON เสีย, offline ใช้ cache, save เก่าโหลดได้, สถานะรับแล้วอยู่รอดหลัง serialize/deserialize
- `npm run dev` ใน browser: จุดแดง → อ่าน → รับ → เงินเพิ่ม → reload แล้วรับซ้ำไม่ได้. ดูทั้ง th/en และจอเล็ก
- **ขออนุญาตก่อน deploy** แล้วเช็ก header ด้วย `curl -I https://rimtang-4b823.web.app/mail.json`
- iPhone: โหลดจดหมายได้จริงผ่าน `capacitor://`, เปิดโหมดเครื่องบินแล้วยังอ่านฉบับเดิมได้
- Commit/push เมื่อสั่งเท่านั้น
