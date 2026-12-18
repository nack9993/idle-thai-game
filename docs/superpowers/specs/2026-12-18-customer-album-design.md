# Customer album (ปลดล็อคลูกค้า) — design

## Context
ตอนนี้ลูกค้าทั้ง 9 ตัว (sheet) โผล่หมดตั้งแต่เริ่มเกม ไม่มีอะไรให้ลุ้น ผู้ใช้อยากให้เกม "น่าเล่น" ขึ้นด้วยการ **สะสมลูกค้า** (เลือกแล้ว):
- ลูกค้าใหม่ **ปลดตอนเปิดเมนูใหม่** (ผูกกับสิ่งที่ผู้เล่นทำอยู่แล้ว)
- มี **สมุดลูกค้า** ตัวที่ยังไม่เจอเป็นเงาดำ + คำใบ้
- ปลดแล้วได้ **โบนัสถาวรเล็กๆ**

## Approaches (เลือก A)
- **A. ย้ายการเลือกตัวละครเข้า core** (`Customer.character`) แล้วสุ่มจากตัวที่ปลดแล้วเท่านั้น: state ชัด, save/offline/test ทำได้, bonus คิดใน economy ได้ตรงๆ ← เลือก
- B. กรองใน render (`sheetFor` ใน `src/render/customerLook.ts`): แก้น้อย แต่ core ไม่รู้ว่าใครมา ทำ "ลูกค้าใหม่เดินมาคนแรก" และสถิติต่อตัวไม่ได้
- C. ปลดตามจำนวนจานที่เสิร์ฟ: ผู้ใช้ไม่เลือก

## Design

### ตารางปลด (my call, ปรับได้)
ปลดครั้งแรกที่ "เคย" เปิดช่องนั้นในทำเลนั้น (ไม่หายตอนย้ายทำเล)

| เมื่อ | ได้ลูกค้า |
|---|---|
| เริ่มเกม (หมูปิ้ง) | officeMan, schoolBoy |
| ซอย: ส้มตำ | grandma |
| ซอย: ผัดไทย | uniGirl |
| ซอย: ก๋วยเตี๋ยว | momKid |
| ซอย: ชาไทย | capGuy |
| ตลาดนัด: ไก่ทอด | schoolGirl |
| ตลาดนัด: หอยทอด | uniBoy |
| ตลาดนัด: น้ำแตงโมปั่น | thaiGirl |

ทำเล 3–5 ยังไม่มีตัวใหม่ (รอ art) ตารางเป็น data เพิ่มตัวทีหลังได้

### Core
- `src/core/customers.ts`: เพิ่ม `CustomerCharId` (9 ตัว), `CHARACTERS` = archetype + น้ำหนัก (คิดจาก `ARCHETYPE_SHEETS` เดิม: น้ำหนักกลุ่ม ÷ จำนวนตัว, capGuy อยู่ 2 กลุ่ม) + `UNLOCKS` ตารางข้างบน
- `customerIdentity` สุ่ม **ตัวละครจากตัวที่ปลดแล้ว** (ถ่วงน้ำหนัก) แล้วได้ archetype จากตัวนั้น ยังใช้ side stream เดิม → order ไม่เปลี่ยน
- `src/core/types.ts`: `Customer.character`, `GameState.album: { met: CustomerCharId[]; fresh: CustomerCharId[] }` (`fresh` = ปลดแล้วยังไม่เดินมา/ยังไม่เปิดดูในสมุด)
- `src/core/actions.ts`: `buyStationLevel` ตอน level 0→1 เรียก `unlockCustomersFor(s, locationIndex, stationId)` คืน event `customerUnlocked`; `prestige` เก็บ `album` ไว้ใน `keep`
- `src/core/tick.ts` spawn: ถ้ามี `fresh` ตัวแรกที่ยังไม่เคยมา → ลูกค้าคนถัดไปเป็นตัวนั้น (ผู้เล่นเห็นทันที)
- `src/core/economy.ts` `globalMultiplier`: ×(1 + 0.02 × จำนวนที่ปลด) → ครบ 9 = +18% (ใช้กับ offline ด้วย เหมือนดาว)
- `src/core/save.ts`: `migrateAlbum` save เก่า = ปลดทุกตัวของทำเลก่อนหน้า + ช่องที่เปิดอยู่ในทำเลนี้ (ไม่ให้ใครเสียตัวที่เคยเห็น); `migrateQueue` เติม `character` จาก archetype+seed ด้วย `sheetFor` เดิม

### Render
- `src/render/customerLook.ts`: `archetypeLook` รับ `character` แล้วใช้ sheet นั้นตรงๆ (`sheetFor` เหลือไว้ใช้ใน migrate/preview)
- ลูกค้าที่ `fresh` มีป้าย "ใหม่!" สีทองเล็กๆ เหนือหัว (ตาม [[glow-not-motion]]: glow ไม่ใช่ motion)

### UI (ทำ mockup ก่อน ตาม memory ui-mockup-first)
1. **UnlockModal** (`src/ui/UnlockModal.tsx`): ถ้าเมนูนี้ปลดลูกค้า โชว์หน้าลูกค้าเป็นเงาดำ + "ลูกค้าใหม่จะมา!" → กดเปิดแล้วเผยหน้า
2. **Toast/การ์ดตอนเสิร์ฟคนใหม่ครั้งแรก**: ใช้ภาพ face จาก `art-export/cutscene-customers/<id>/face/` (copy เฉพาะที่ใช้เข้า `src/assets`) + ชื่อ + "+2% รายได้"
3. **สมุดลูกค้า**: grid 3×3, ตัวที่ปลด = หน้า + ชื่อ + กลุ่ม + เสิร์ฟไปกี่จาน (นับใน `album`), ยังไม่ปลด = เงา + "เปิด<เมนู>ที่<ทำเล>" + โบนัสรวมด้านบน ทางเข้า: ตัดสินใน mockup (ตัวเลือก: ปุ่มใน HUD บน / ในแผนที่ทำเล)
- `src/ui/i18n.ts`: ชื่อลูกค้า TH/EN + ข้อความ

### เอกสาร
- `CHANGELOG.md` 1 บรรทัดไทย; อัปเดต `docs/game-overview.md` และ `docs/adding-a-customer.md` (เพิ่มขั้น "ใส่ในตาราง UNLOCKS")

## ลำดับทำ
1. เขียน design doc `docs/superpowers/specs/2026-12-18-customer-album-design.md` + mockup HTML (UnlockModal, การ์ดลูกค้าใหม่, สมุด) → ผู้ใช้ดู/แก้
2. core + tests (TDD) → 3. render → 4. UI → 5. balance → 6. docs
ทำบน branch ใหม่ `feat/customer-album` จาก main (ตอนนี้อยู่ `feat/sek-portraits` ที่ยังไม่ push)

## Verification
- `npm test`: test ใหม่ใน core — เริ่มเกมเจอแค่ 2 ตัว; เปิดส้มตำได้ grandma; ย้ายทำเลแล้วสมุดยังอยู่; เปิดช่องซ้ำที่ทำเลถัดไปไม่ปลดซ้ำ; fresh มาเป็นคนถัดไป; order ไม่เปลี่ยน (seed เดิม); migrate save เก่าได้ตัวครบตามทำเล; multiplier +2%/ตัว
- `npx tsx tools/sim.ts`: เวลาต่อทำเลไม่เร็วขึ้นเกิน ~10%
- `npm run dev` + browser: เกมใหม่ → เปิดส้มตำ → เห็นเงาใน modal → ป้าเดินมาพร้อม "ใหม่!" → การ์ด → สมุดอัปเดต; โหลด save เก่า
- iPhone test หลังผู้ใช้ลอง

## Mockup
https://claude.ai/artifact/M6Y6w5pkWeewo2RHkAvhN9 (ชื่อลูกค้าในนั้นเป็นตัวอย่าง ยังไม่ได้ตั้งจริง)

## Dependency
ภาพหน้าลูกค้า (`art-export/cutscene-customers/`) อยู่ใน commit 21c7081 บน `feat/sek-portraits` ยังไม่อยู่ใน main ต้อง cherry-pick หรือ merge ก่อนทำ UI

## Decisions (2026-12-18, ผู้ใช้ให้ตัดสินเอง)

### หน้าตา
- สมุด = สมุดจริง: ปกอิฐ ห่วงสปริง กระดาษมีเส้น ลูกค้าเป็นรูปโพลารอยด์แปะเทป (วัสดุของตัวเองแบบ board/clip/crate)
- ฟอนต์ลายมือ **Itim** เฉพาะบนกระดาษสมุดและการ์ดลูกค้าใหม่ (bundle ไฟล์ font เพิ่ม, subset ไทย+ละติน)
- การ์ดลูกค้าใหม่: รูปตกลงมา + "ล้างรูป" จากเงาเป็นสี เป็น motion เดียว ปิดเมื่อ reduced motion

### ทางเข้า
ปุ่มที่ 3 ใน `.side-btns` (ข้าง GiftButton / MailButton) เป็นรูปสมุด art ทำแบบ mailbox (ปกติ/lit/glow จาก Gemini kit) มีลูกค้าใหม่ = แสงทอง + เลขจำนวน `fresh` มี `data-tut="album"`

### ชื่อลูกค้า + คำพูดตอนเจอครั้งแรก
| id | TH | EN | มาเพราะ | คำพูด |
|---|---|---|---|---|
| officeMan | พี่เอก | Ek | เริ่มเกม | "ขอด่วนเลยนะ บ่ายโมงมีประชุม" |
| schoolBoy | น้องภูมิ | Phum | เริ่มเกม | "หมูปิ้งสองไม้ครับ ข้าวเหนียวด้วย!" |
| grandma | ยายสมศรี | Grandma Somsri | ส้มตำ | "ส้มตำร้านนี้รสจัดถูกใจ ยายจะมาบ่อยๆ นะ" |
| uniGirl | น้องมิว | Mew | ผัดไทย | "ผัดไทยหน้ามอแพ้ร้านนี้เลยอะ" |
| momKid | แม่แอนกับน้องข้าวปั้น | Ann & Khaopan | ก๋วยเตี๋ยว | "น้องข้าวปั้นชอบเส้นเล็กน้ำใสค่ะ" |
| capGuy | ต้นกล้า | Tonkla | ชาไทย | "ตระเวนกินมาทั้งซอย ชาไทยแก้วนี้ดีสุด" |
| schoolGirl | น้องใบเตย | Baitoey | ไก่ทอด | "ไก่ทอดกรอบๆ เลิกเรียนต้องแวะ" |
| uniBoy | ไอซ์ | Ice | หอยทอด | "หอยทอดกรอบนอกนุ่มใน ให้สิบเต็ม" |
| thaiGirl | มะลิ | Mali | น้ำแตงโมปั่น | "ร้อนๆ แบบนี้ต้องแตงโมปั่นร้านนี้" |
