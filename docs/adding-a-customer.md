# เพิ่มลูกค้าใหม่ 1 ตัว

แบ่งเป็น 2 ส่วน ทำแยกกันได้:

- **ส่วน A: เดินเข้าร้านได้** ต้องมี ใช้รูปที่ generate 2 รูป
- **ส่วน B: พูดใน cutscene ได้** ทำเมื่อจะมีฉาก ใช้รูปที่ generate 1-2 รูป

## ตัดสินใจก่อนเริ่ม

| เรื่อง | ตัวอย่าง |
|---|---|
| ใคร ผม ชุด ของที่ถือ | คนส่งของ หมวกกันน็อก เสื้อส้ม |
| ID ในเกม (camelCase) และชื่อ folder (snake_case) | `deliveryGuy`, `delivery_guy` |
| อยู่กลุ่มไหน | `local` |
| ท่าตอนรอคิว 1 ท่า ต้องไม่ซ้ำกับตัวอื่น | ก้มดูมือถือ |
| มี cutscene ไหม | ยังไม่มี |

เลี่ยงสีชมพูสดและม่วงสดบนตัวละคร เพราะพื้นหลังเป็น magenta จะโดนตัดหายไปด้วย

### กลุ่มมีผลกับความถี่ที่เจอ

โอกาสเจอแต่ละตัว = โอกาสของกลุ่ม ÷ จำนวนตัวในกลุ่ม เพิ่มตัวใหม่แล้วตัวเดิมในกลุ่มจะเจอน้อยลง

| กลุ่ม | โอกาส | ตัวที่มีตอนนี้ | ตัวละ |
|---|---|---|---|
| `office` | 25% | officeMan | 25% |
| `student` | 25% | schoolBoy, schoolGirl, uniGirl, uniBoy | 6.25% |
| `local` | 25% | grandma, capGuy | 12.5% |
| `foodie` | 15% | capGuy, thaiGirl | 7.5% |
| `family` | 10% | momKid | 10% |

ตัวเดียวอยู่ได้หลายกลุ่ม (capGuy รวมได้ 20%) กลุ่มที่ควรเติมก่อนคือ `office` กับ `family` เพราะมีตัวเดียว เจอหน้าซ้ำตลอด

## ส่วน A: เดินเข้าร้านได้

### A1. รูปเดิน 4 ทิศ + ท่ายืน (generate 1 รูป)

1. `tools/nb3/sheet.sh new <char_id>` แล้วเขียนรายละเอียดใน `pixel_chars/<char_id>/character.txt`
2. `tools/nb3/sheet.sh prompt <char_id>` ได้ prompt ใน clipboard
3. Generate ใน Nano Banana: แนบ `inputs/image1_starter.png` และ `inputs/image2_walk_all_2x2.png` ตั้ง 4:3, 4K
4. `tools/nb3/sheet.sh build <char_id> <รูปที่ได้> <camelId>`
5. ดู preview: ตัวสูงเท่ากันทุกท่า เท้าไม่ลอย ด้านหลังไม่มีหน้า ของที่ถือไม่หายบางเฟรม

ถ้า build บอก import failed (สีเยอะเกิน) ให้ import เอง เพิ่มเลขท้ายทีละนิด visitorGuide ใช้ 34:
`npx tsx tools/importSheet.ts pixel_chars/<char_id>/out/<char_id>_walk.png <camelId> 34`

### A2. ใส่ชื่อในโค้ด (2 ไฟล์)

- `src/art/sheetCustomers.ts`: import, `SHEET_IDS`, `SHEET_CUSTOMERS` ถ้าในรูปมีเด็กอยู่แล้ว ใส่ `SHEETS_WITH_CHILD` ด้วย
- `src/render/customerLook.ts`: ใส่ ID ใน `ARCHETYPE_SHEETS` ของกลุ่มที่เลือก

ต้องทำก่อน A3 เพราะ `importFidget.ts` ใช้สีจากตัวที่ลงชื่อไว้แล้ว

### A2b. ใส่ในสมุดลูกค้า

- `src/core/customers.ts`: เพิ่มใน `CHARACTERS` บอกว่าเจอตอนเปิดเมนูไหน ที่ทำเลไหน
- รูปหน้าใน `src/assets/customers/<camelId>.webp` (ตัดจากรูปใหญ่ใน B1 หรือจากท่ายืน)
- `src/ui/i18n.ts`: `cust_<camelId>` ชื่อ ทั้งไทยและอังกฤษ (พร้อมคำพูดบนการ์ด ดูตัวที่มีแล้วเป็นแบบ)

### A3. ท่าตอนรอคิว (generate 1 รูป)

ลูกค้าทุกตัวต้องมี ไม่งั้น test ไม่ผ่าน

1. เตรียม `input.png`: ท่ายืนด้านหลังของตัวนั้น 4 ตัวเรียงกัน บนพื้น magenta 16:9 **ยังไม่มี script ทำให้** ขนาดที่ต้องตรงคือ grid 128×72 ช่องละ 32 เท้าอยู่แถว 58
2. เขียน `prompt.txt` โดยแก้จากตัวที่มีแล้วใน `pixel_chars/fidgets/` สั่งให้วาดใหม่เฉพาะแขน
3. Generate ที่ 16:9, 2K ถ้าเพี้ยนให้เริ่มใหม่จาก `input.png` อย่าแก้ต่อจากรูปเพี้ยน
4. `~/.cache/nb3venv/bin/python tools/nb3/extract_fidget.py <รูป> <folder>`
5. `npx tsx tools/importFidget.ts <folder>/strip.png <camelId> <ชื่อท่า>`
6. `src/art/sheetFidgets.ts`: import, เขียนจังหวะเฟรม (ใช้ครบทุกเฟรม), ใส่ใน `SHEET_FIDGETS` ใต้ท่าที่ใกล้สุด: `scratch`, `stretch`, `peek`, `tap`, `watch`, `hop`

### A4. เช็ค

- [ ] `npm run build` และ `npm test` ผ่าน (มี test ตรวจทุกตัวใน `SHEET_IDS` ให้เอง)
- [ ] `npm run dev` แล้วเปิด `/sprites.html` ดูท่าเดินกับท่ายืน
- [ ] ในเกม: เดินเข้า ต่อคิว เล่นท่ารอ รับของ เดินออก
- [ ] ดูบน iPhone จริง
- [ ] เพิ่ม 1 บรรทัดใน `CHANGELOG.md`

## ส่วน B: พูดใน cutscene ได้

### B1. รูปใหญ่

| ไฟล์ | รูป | ต้องมีไหม |
|---|---|---|
| `moods.jpeg` | แนวนอน 16:9 ตัวเดียวกัน 4 ท่าเรียงกัน: ยิ้ม, หัวเราะ, ดีใจ, ตกใจ | ต้องมี |
| `neutral.jpeg` | แนวตั้ง 9:16 ยืนเต็มตัว 1 ตัว | ไม่มีก็ได้ ใช้หน้ายิ้มแทน |

- พื้น `#FF00FF` เรียบ ไม่มีเงา
- เรียงอารมณ์ตามลำดับนี้เท่านั้น เพราะ tool ตั้งชื่อไฟล์ตามตำแหน่ง ไม่ได้อ่านป้าย
- แต่ละตัวห้ามแตะกัน และป้ายชื่อต้องมีช่องว่างจากหัว
- ท่าดีใจให้มืออยู่ใกล้หน้าอก ถ้าชูกำปั้นกว้าง รูปครึ่งตัวจะตัดมือขาด

Prompt ตั้งต้น (ร่างไว้ ยังไม่เคยลอง ถ้ามีอันที่ใช้อยู่แล้วได้ผลดี ให้เอามาแทน) แนบ `neutral.jpeg` หรือรูปตัวละครไปด้วย:

```text
Using the attached character, draw the SAME character 4 times in one row, full body, head to shoes.
Keep the face, hair, outfit, colors, height and pixel block size identical in all 4.
Left to right:
1. gentle closed-mouth smile, arms relaxed at the sides
2. laughing with eyes closed, one hand near the mouth
3. delighted, open smile, both hands held close to the chest
4. shocked, wide eyes, open mouth, both hands on the cheeks
Pixel art with a 1-block dark outline. 16:9, flat solid #FF00FF background.
Clear empty space between the figures, all feet on the same ground line.
No text, no shadow, no props, no pink or magenta on the character.
```

### B2. ตัดรูป

1. วางไฟล์ใน `art-src/storytelling/customers/<camelId>/`
2. `~/.cache/nb3venv/bin/python tools/cutCustomers.py`
3. ได้ `full/` (เต็มตัว) และ `face/` (ครึ่งตัว 432×432) ใน `art-export/cutscene-customers/<camelId>/`
4. ดูขอบว่าไม่มีสีชมพูติด และมือไม่ขาด

ถ้ามีคนที่สองในรูปแบบ momKid ต้องเพิ่มตำแหน่งหน้าใน tool เอง

### B3. ใส่ในเกม (ทำตอนมีฉากแล้วเท่านั้น)

ทุกไฟล์ใน `src/assets/storytelling/characters/` ติดไปกับแอปและโหลดก่อนเริ่มเรื่อง จึงย้ายมาเฉพาะหน้าที่ฉากใช้

1. Copy จาก `face/` ไป `src/assets/storytelling/characters/<camelId>/<อารมณ์>.webp`
2. `src/story/types.ts`: เพิ่ม ID ใน `CharId`
3. `src/story/characters.ts`: ชื่อไทย/อังกฤษ, ตำแหน่ง, `expressions` และ `defaultExpression` (ต้องเป็นหน้าที่มีไฟล์จริง เช่น `smile`)
4. เขียนบทเป็น `Story` แบบ `src/story/opening.ts` ทุกบรรทัดมีไทยและอังกฤษ
5. ต่อจุดที่ให้เล่น **ยังไม่มีระบบเล่นฉากของลูกค้า** ตอนนี้มีแค่เรื่องเปิดเกม ฉากแรกต้องทำส่วนนี้เพิ่ม รวมถึงจำว่าเล่นแล้ว

## ถ้าจะเพิ่มกลุ่มใหม่

ปกติไม่ต้อง ใช้กลุ่มเดิมง่ายกว่า ถ้าจำเป็น:

- `src/core/customers.ts`: `ArchetypeId` และ `ARCHETYPES` (ชื่อ, น้ำหนัก) น้ำหนักใหม่ทำให้ทุกกลุ่มเดิมเจอน้อยลง
- `src/render/customerLook.ts`: `IDLE_STYLES`, `ARCHETYPE_LOOKS`, `ARCHETYPE_SHEETS`

## ใครทำอะไร

| คุณ | Claude |
|---|---|
| เลือกตัวละคร กลุ่ม และท่ารอคิว | เขียน `character.txt` และ prompt ทุกอัน |
| Generate รูป 2 รูป (มี cutscene 3-4 รูป) | ทำ `input.png`, ตัดรูป, import, แก้โค้ด, test |
| ดูว่าสวยไหม ลองบน iPhone | แก้ตามที่บอก |

## ควรทำก่อนเพิ่มตัวถัดไป

- **Script ทำ `input.png` ของท่ารอคิว** ตอนนี้เป็นขั้นเดียวในส่วน A ที่ยังไม่มี tool
- **Backup `pixel_chars/`** folder นี้ไม่อยู่ใน git รูปต้นฉบับ prompt และ `character.txt` มีอยู่ในเครื่องเดียว
