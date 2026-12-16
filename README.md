# ระบบ IT บริหารสถานศึกษา

| โฟลเดอร์ | Stack | Port |
|---|---|---|
| `api/` | Bun + Elysia + Prisma 7 + PostgreSQL | 3000 (`/api/*`) |
| `web/` | SvelteKit + Tailwind | 5173 (proxy `/api` → 3000) |
| `api/pdf/` | Python + WeasyPrint + Jinja (รายงาน PDF) | - (รันใน Docker เท่านั้น) |

## ติดตั้งครั้งแรก

1. ตั้งค่า DB: แก้ `api/.env` ใส่ user/password ของ Postgres ใน `DATABASE_URL` (ดูตัวอย่างใน `api/.env.example`)
2. สร้างตาราง + ใส่ข้อมูลตัวอย่าง

```powershell
cd api
bun run db:migrate   # สร้าง database "attendance" + migration แรก
bun run db:seed
```

## รัน (2 terminal)

```powershell
cd api; bun run dev
```

```powershell
cd web; npm run dev
```

เปิด http://localhost:5173 — หน้าแรกมีส่วน **เริ่มต้นใช้งาน** (`web/src/routes/GettingStarted.svelte`) บอกทีละขั้นสำหรับครู เครื่องสแกนที่ประตู ผู้ดูแลระบบ นักเรียน และผู้ปกครอง (ตารางฝ่ายในนั้นอ่านจาก `DEPARTMENT_ACCESS` เอง) · คู่มือผู้ใช้ฉบับเต็ม: [docs/user-manual.md](docs/user-manual.md)

## Test

```powershell
cd api; bun test        # API: ฐานข้อมูลทดสอบจริง (Postgres)
cd web; bun test        # หน้าเว็บ: ฟังก์ชันล้วน + ตรวจว่าค่าที่หน้าเว็บก๊อปมาจาก API ยังตรงกัน
```

- API ใช้ฐานข้อมูลแยก (ชื่อเดียวกับใน `DATABASE_URL` + `_test` หรือกำหนดเองด้วย `TEST_DATABASE_URL`) — `test/setup.ts` รัน migration ให้เอง ไม่แตะข้อมูล dev
- **ทุกไฟล์เทสต์เริ่มจากฐานข้อมูลว่าง:** `bun test` รันทุกไฟล์ใน process เดียวบนฐานข้อมูลเดียว ไฟล์ที่ใช้ฐานข้อมูลต้องเรียก `beforeAll(resetDatabase)` (จาก `test/reset.ts`) เป็นอย่างแรก แล้วค่อยสร้างข้อมูลของตัวเอง — `resetDatabase` ล้างทุกตาราง (อ่านรายชื่อจาก Postgres เอง โมเดลใหม่ไม่ต้องแก้) ยกเว้น `Period` ที่ migration ใส่ไว้
- `cd api; bun run test:ci` = สิ่งที่ CI รัน: `bun test` → รันอีกรอบโดยกลับลำดับไฟล์ (เทสต์ที่พึ่งข้อมูลของไฟล์อื่นจะพังตรงนี้) → `prisma migrate diff` ตรวจว่าแก้ `schema.prisma` แล้วมี migration ตามมาด้วย
- `web/test/api-contract.test.ts` อ่านไฟล์ของ API ตรงๆ: กฎฝ่าย→เมนู (`DEPARTMENT_ACCESS`), ชื่อฝ่าย, ชื่อโมเดลใบหน้า (`FACE_MODEL` = `CURRENT_FACE_MODEL`) และ SHA-256 ของไฟล์โมเดลใน `web/static/face-models` ต้องตรงกัน — แก้ฝั่งเดียวแล้ว CI จะแดง

**CI (`.github/workflows/ci.yml`)** รันทุก push เข้า `main` และทุก pull request: job API typecheck + `test:ci` ใน Docker stage `pdf` (Bun + WeasyPrint + ฟอนต์ เหมือน Railway, ได้ PDF จริง) กับ Postgres 18 · job Web รัน `svelte-check` + `bun test` + `vite build` · Railway รอ CI ผ่านก่อน deploy `main`

บัญชีทดสอบ (สร้างจาก `api/prisma/seed.ts`, ใช้เฉพาะ dev):
- แอดมิน: ลิงก์ "เข้าสู่ระบบผู้ดูแล" → `admin@school.ac.th` / `admin1234`
- ครู: เลือกชื่อใดก็ได้ → PIN `1234` (บน production seed จะไม่ตั้ง PIN ให้ — แอดมินต้องตั้ง PIN ให้ครูแต่ละคน)

## การเข้าสู่ระบบ

- **ครู:** เลือกชื่อ + PIN 4 หลัก (แอดมินเป็นคนตั้ง) → เครื่องจำไว้ 180 วัน (token เก็บใน browser)
  - PIN ผิด 5 ครั้งติด → ล็อกครูคนนั้น 15 นาที · ผิดเกิน 30 ครั้ง/15 นาทีจาก IP เดียว → บล็อก IP
  - เปลี่ยน PIN เองได้ (เครื่องอื่นหลุด เครื่องนี้ใช้ต่อ)
- **แอดมิน:** อีเมล + รหัสผ่าน (7 วัน) · เปลี่ยนรหัสผ่านได้จากเมนูด้านล่างซ้าย (อย่างน้อย 8 ตัว; session แอดมินอื่นหลุด) · เพิ่มครู = แอดมินกรอก PIN เอง · "ตั้ง PIN" (ปุ่มกุญแจ) = PIN ใหม่ที่แอดมินกรอก + ปลดล็อก + ทุกเครื่องของครูคนนั้นหลุด
- **JWT:** `{ sub, role: "teacher" | "admin", signature, time }` — `signature` = HMAC-SHA256(salt, hash ของ PIN/รหัสผ่านที่เก็บใน DB), `time` = เวลาออก token (ISO 8601 + timezone). ทุก request หลังบ้านคำนวณ signature ใหม่จาก hash ปัจจุบันแล้วเทียบ — เปลี่ยน/ตั้ง PIN หรือรหัสผ่านใหม่ = token เก่าใช้ไม่ได้ทันที. salt = `TOKEN_SIGNATURE_SALT` (ถ้าไม่ตั้งใช้ `JWT_SECRET`)

## Deploy (Railway)

`Dockerfile` ที่ root build หน้าเว็บเป็น static SPA แล้วให้ Elysia เสิร์ฟทั้ง `/api` และหน้าเว็บใน service เดียว
ตอน start จะรัน `prisma migrate deploy` แล้วถ้าฐานข้อมูลยังว่าง (ไม่มีผู้ใช้เลย) จะสร้างแอดมินคนแรกจาก env:

- `ADMIN_EMAIL`, `ADMIN_PASSWORD` (อย่างน้อย 8 ตัว) — **ต้องตั้งก่อน deploy ครั้งแรก** ไม่งั้น container จะหยุดพร้อมบอกให้ตั้ง; สร้างแอดมินเสร็จแล้วลบ `ADMIN_PASSWORD` ออกได้
- production ไม่ใส่ข้อมูลตัวอย่าง และ `seed.ts` (ล้างฐานข้อมูล + บัญชีทดสอบ) ไม่ยอมรันเมื่อ `NODE_ENV=production`

หน้าเว็บส่ง header `Content-Security-Policy` (สคริปต์เฉพาะจากเว็บนี้ + สคริปต์ inline ของ build ที่ยืนยันด้วย hash ซึ่งคำนวณจาก `index.html` ตอน start)
service `web` ผูกกับ GitHub branch `main` — push แล้ว deploy อัตโนมัติ

## บอท LINE (กลุ่มผู้ปกครองของแต่ละห้อง)

บอทอยู่ในกลุ่ม LINE ของห้อง ใครในกลุ่มพิมพ์ "สรุป" → บอทตอบจำนวน มา/สาย/ขาด/ลา ต่อคาบ แล้วตามด้วย**รายงานรายวัน (PDF เดียวกับบนเว็บ) เป็นรูปภาพ** หน้าละรูป — มีชื่อนักเรียนทั้งห้องพร้อมสถานะ ทุกคนในกลุ่มเห็น
บอท LINE ส่งไฟล์ไม่ได้ จึงแปลง PDF เป็น PNG (`api/pdf/pdf_to_png.py`) ให้ LINE มาดึงจาก `/api/public/classrooms/:id/report-image` · ถ้าไม่มี `APP_URL` แบบ https หรือสร้าง PDF ไม่ได้ จะส่งการ์ดตัวเลขอย่างเดียวแทน
การ**ตอบ** (reply) ไม่นับโควต้า LINE OA · การ**ส่งเอง** (push รายวัน) นับ 1 ข้อความต่อสมาชิก 1 คนในกลุ่ม — จึงปิดไว้เป็นค่าเริ่มต้น
ไม่ตั้งค่า LINE = เว็บไม่มีปุ่ม "กลุ่ม LINE" และ `/api/line/webhook` ตอบ 503

**ตั้งค่าครั้งแรก (แอดมิน)**

1. สร้าง LINE Official Account ที่ manager.line.biz → ตั้งค่า → Messaging API → เปิดใช้ (สร้าง provider ได้เลย)
2. ใน LINE Official Account Manager → ตั้งค่าการตอบกลับ: เปิด **Webhook**, ปิด **ข้อความตอบกลับอัตโนมัติ** และ **ข้อความทักทาย**; ตั้งค่าบัญชี → เปิด **อนุญาตให้บัญชีเข้าร่วมกลุ่มแชท**
3. ที่ developers.line.biz → channel ของบัญชีนี้: แท็บ Basic settings คัดลอก **Channel secret**, แท็บ Messaging API กด Issue **Channel access token (long-lived)**
4. Railway → service → Variables: `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `APP_URL` (เช่น `https://chainakamwittaya.up.railway.app` — LINE ดึงรูปรายงานจากที่อยู่นี้) และถ้าต้องการส่งสรุปเองทุกวัน `LINE_DAILY_PUSH_AT="16:30"` (เวลาไทย จันทร์–ศุกร์ ข้ามห้องที่วันนั้นยังไม่ได้เช็คชื่อ)
5. แท็บ Messaging API → Webhook URL: `https://<โดเมน>/api/line/webhook` → กด Verify (ต้องขึ้น Success) → เปิด Use webhook

**ผูกกลุ่มกับห้อง (ครูที่ปรึกษาหรือแอดมิน)** — หน้าห้องเรียน → ปุ่ม "กลุ่ม LINE": เพิ่มบัญชีบอทเป็นเพื่อน → เชิญบอทเข้ากลุ่ม → กด "สร้างรหัส" แล้วพิมพ์รหัส 6 ตัวในกลุ่มภายใน 10 นาที (ใช้ได้ครั้งเดียว; รหัสเก็บในหน่วยความจำ — restart server แล้วต้องสร้างใหม่) · หน้าเว็บขึ้นชื่อกลุ่มเองเมื่อผูกสำเร็จ · การผูก/ยกเลิกถูกบันทึกในประวัติ

`groupId` ได้จาก webhook ตอนบอทถูกเชิญเข้ากลุ่ม (event `join`) — ไม่ต้องดักจากแอป LINE · บอทไม่เก็บข้อความในกลุ่ม; ตอบเฉพาะ "สรุป", "สรุปวันนี้", "วิธีใช้" และรหัสผูกกลุ่ม · การส่ง 1 ครั้ง (ข้อความ + รูปไม่เกิน 4 หน้า) นับโควต้าเป็น 1 ข้อความต่อสมาชิก · ทุก request จาก LINE ตรวจลายเซ็น (`x-line-signature` = HMAC-SHA256 ด้วย channel secret) ก่อนอ่าน

## รายงาน PDF

`api/pdf/render.py` รับชื่อ template ทาง argv และข้อมูลรายงานเป็น JSON ทาง stdin แล้วเขียน PDF ออกทาง stdout — API เรียกผ่าน `api/src/shared/pdf.ts` ตอนเปิดลิงก์ PDF ในหน้ารายงาน

```
api/pdf/
  render.py                           # JSON (stdin) → Jinja → HTML → WeasyPrint → PDF (stdout)
  templates/
    official-letter.html.j2           # แม่แบบหนังสือราชการ: ตรา, ที่/ส่วนราชการ, วันที่, เรื่อง (ไม่มีบรรทัดเรียน), เลขหน้า, CSS ตาราง
    student-attendance-letter.html.j2 # หนังสือแจ้งการมาเรียนของนักเรียนรายคน ตามช่วงวันที่ (extends official-letter)
    room-daily-letter.html.j2         # หนังสือรายงานการเช็คชื่อของห้อง วันเดียว (extends official-letter)
    room-summary-letter.html.j2       # หนังสือสรุปการมาเรียนของห้องตามช่วงวันที่ (เช่น 90 วัน) แถวละนักเรียน (extends official-letter)
    room-teaching-survey.html.j2      # แบบสำรวจการเรียนการสอน (ฟอร์มกระดาษของโรงเรียน) วันเดียวของห้อง: ตารางนักเรียน × ชั่วโมงที่ + แผงรายคาบ (รหัสวิชา, ผู้สอน, ช่องเรื่องที่สอน/ลายมือชื่อให้เขียนมือ) + หมายเหตุ/ลงชื่อครูประจำชั้น — ไม่ใช่หนังสือราชการ จึงไม่ extends official-letter
    _subject-legend.html.j2           # ตารางรหัสวิชา → ชื่อวิชา ท้ายรายงานนักเรียน (include) · รายงานห้องใช้หมายเหตุรายคาบแทน
```

- ข้อมูลนักเรียน (`student-attendance-letter`): `{ school: { name, logo }, subjects, fromDate, toDate, student, records }` (ไม่ใช้ชื่อ `from` เพราะเป็นคำสงวนของ Jinja)
- ข้อมูลห้องวันเดียว (`room-daily-letter`): `{ school, subjects, date, classroom, students, sessions }` — `sessions[].records` เป็น `{ studentId: status }` คนที่ไม่มีสถานะแสดง `–`, `sessions[].recordedBy` = ครูผู้สอน (ขึ้นในหมายเหตุใต้ตารางคู่กับรหัสและชื่อวิชาของแต่ละคาบ) · โฮมรูม = คาบ `0` รหัสวิชา `HOMEROOM`: รายงานห้องแยกเป็นคอลัมน์ "โฮมรูม" หน้า "คาบที่" และหมายเหตุขึ้นครูประจำชั้น, รายงานนักเรียนแสดงคาบเป็น "โฮมรูม" ไม่มีรหัสวิชา
- แบบสำรวจ (`room-teaching-survey`): ข้อมูลชุดเดียวกับรายงานห้อง ใช้ `students[].code` เป็นเลขประจำตัว, `classroom.homeroomTeachers` (รายชื่อ) ลงชื่อครูประจำชั้นในกล่องหมายเหตุขวาล่าง (มีช่องลงชื่ออย่างน้อย 2 ช่อง ขาดชื่อเว้นเป็นเส้นจุด), เพิ่ม `lunchAfterPeriod` ได้ (ค่าเริ่มต้น 4) · ไม่มีโฮมรูมเหมือนฟอร์มกระดาษ (คาบ `0` ในข้อมูลถูกข้าม) · แสดงชั่วโมงที่ ๑–๗ เสมอ (มากกว่านั้นถ้ามีคาบเกิน) · เครื่องหมาย `✓` มา (ฟอนต์ DejaVu Sans เพราะ Sarabun ไม่มี ✓) `ส` สาย `ข` ขาด `ล` ลา, ช่องว่าง = คาบนั้นไม่ได้เช็คชื่อ, `–` = เช็คแล้วแต่นักเรียนคนนั้นไม่มีสถานะ
- ข้อมูลสรุปห้อง (`room-summary-letter`): `{ school, fromDate, toDate, classroom, students: [{ number, prefix, firstName, lastName, counts: { present, late, absent, leave } }] }` — API นับมาให้แล้ว (template แค่บวกคอลัมน์ "รวม" กับแถว "รวมทั้งห้อง") · ทุกคนเป็น 0 = เขียนว่ายังไม่มีการเช็คชื่อ
- `subjects` = `{ รหัสวิชา: ชื่อวิชา }` ใช้ทำตารางรหัสวิชาท้ายรายงาน (เฉพาะรหัสที่อยู่ในรายงาน) · รหัสที่ไม่มีชื่อ หรือไม่ส่ง `subjects` มาเลย แสดง `–`
- `school.logo` เป็น `data:` URI หรือ `null` — WeasyPrint ถูกล็อกให้โหลดได้แค่ `data:` (ไม่ไปเปิด URL/ไฟล์บนเซิร์ฟเวอร์) และ Jinja เปิด `autoescape`
- รูปแบบหนังสือราชการ (หนังสือภายนอก): A4 ขอบแคบกว่าระเบียบ (บน 1.2 / ขวา-ล่าง-ซ้าย 1.5 ซม. เหลือกว้าง 18 ซม.), ตัวอักษร 14pt (ตาราง 12–12.5pt), หัวข้อตัวหนา, เลขไทยทั้งฉบับ, เลขหน้า `- ๒ -` เริ่มหน้าสอง · ไม่มีส่วนลงนามท้ายหนังสือ · เลขที่หนังสือเว้นเป็นเส้นจุดให้เขียนมือ · วันที่ของหนังสือ = วันที่พิมพ์ (เวลาไทย) · ตารางรายห้องแยกคอลัมน์ คำนำหน้า / ชื่อ / นามสกุล กว้างพอดีชื่อที่ยาวที่สุดแล้วจัดกึ่งกลาง (แบบ AutoFit ของ Word) · เกิน 18 ซม. เมื่อไหร่ คาบหดก่อน (ต่ำสุด 0.85 ซม.) แล้วชื่อหยุดที่ 2.5 ซม. นามสกุลยาวเกินจึงขึ้นบรรทัดใหม่ ไม่ล้นกระดาษ
- ตอนนี้ใช้ตราโรงเรียน (`school.logo`) ตรงตำแหน่งครุฑ — ถ้าจะใช้ครุฑต้องใส่ไฟล์ครุฑมาตรฐานของหน่วยงานเอง
- filter ใน `render.py`: `thai_date` (`3 ธ.ค. 2569`), `thai_date_full` (`3 ธันวาคม 2569`), `thai_digits` (`2569` → `๒๕๖๙`), `thai_weekday` (`2026-12-03` → `พฤหัสบดี`), `fit_width(pt=12)` (ความกว้างคอลัมน์ ซม. ที่พอดีข้อความยาวสุด ประมาณจากจำนวนตัวอักษรที่ไม่ใช่สระบน/ล่าง × 0.27 ซม.)
- ฟอนต์ Sarabun (Cadson Demak, OFL — ตัวเปิดของ TH Sarabun New) อยู่ใน `api/pdf/fonts/` แล้ว Docker คัดลอกไปไว้ที่ `/usr/local/share/fonts` · ไม่ใช้ Laksaman ของ TLWG แล้ว เพราะคัดลอกข้อความไทยจาก PDF ออกมาเพี้ยน

WeasyPrint ต้องใช้ Pango ซึ่งไม่มีบน Windows — ลอง render template เดี่ยวๆ ใน Docker stage `pdf` (Python อยู่ที่ `/opt/pdf/bin/python`) โดยบันทึก JSON ตามรูปข้างบนไว้ที่ `api/pdf/out/data.json` ก่อน:

```powershell
docker build --target pdf -t attendance-pdf .
```

```powershell
docker run --rm -v "${PWD}/api/pdf:/pdf" attendance-pdf sh -c "/opt/pdf/bin/python /pdf/render.py student-attendance-letter < /pdf/out/data.json > /pdf/out/student-attendance-letter.pdf"
```

ใช้ `sh -c "..."` เพราะ PowerShell 5.1 ไม่รองรับ `<` และ `>` ของมันแปลงไบต์ PDF เป็นข้อความจนไฟล์เสีย · ไฟล์ทดลองอยู่ใน `api/pdf/out/` (ไม่ commit)

## สิทธิ์

| บทบาท | ทำได้ |
|---|---|
| ไม่ได้เข้าสู่ระบบ | หน้าแรก `/` = ค้นหานักเรียน/ห้อง แล้วดูรายงานการเช็คชื่อ (`/report/student/:id`, `/report/room/:id`) — เปิดให้ทุกคน ไม่จำกัด |
| นักเรียน | เข้าสู่ระบบด้วยรหัสนักเรียน รหัสผ่าน = รหัสนักเรียนต่อด้วยเลขที่ (เช่น 64001 เลขที่ 12 → 6400112 หรือ 64001 เลขที่ 5 → 640015 / 6400105; โรงเรียนเลือกแบบนี้เพื่อไม่ต้องแจกรหัส — ใครรู้ทั้งสองอย่างก็เข้าได้) แล้วแก้ได้แค่ชื่อเล่นกับรูปโปรไฟล์ของตัวเอง ทุกการแก้ถูกบันทึกในประวัติ; ชื่อเล่นขึ้นในรายชื่อห้องของครูเท่านั้น ไม่ขึ้นในรายงานสาธารณะ |
| ครู | เช็คชื่อได้ทุกห้อง (เลือกห้อง → คาบ → กรอกรหัสวิชาเอง, ย้อนหลังได้ 14 วัน), ดูรายชื่อนักเรียนทุกห้อง, บันทึกคะแนนความประพฤติ, ลงทะเบียนใบหน้าตัวเอง · **เฉพาะห้องที่เป็นครูประจำชั้น:** เพิ่ม/แก้/ลบนักเรียน แก้ข้อมูลห้อง อนุมัติใบลา ผูกกลุ่ม LINE ลงทะเบียนใบหน้านักเรียน · เมนูเพิ่มตาม **ฝ่าย** ดูด้านล่าง |
| แอดมิน | ทุกอย่าง + เพิ่ม/ลบห้อง, กำหนดครูประจำชั้น, จัดการครู (PIN + ฝ่าย), จัดการรายชื่อนักเรียนทุกห้อง, จัดการรายวิชาของแต่ละระดับชั้น |

**ฝ่าย (4 ฝ่ายของโรงเรียน):** แอดมินระบุฝ่ายให้ครูที่ `/admin/teachers` (หลายฝ่ายได้ + หัวหน้าฝ่าย; ตาราง `TeacherDepartment`) · ฝ่ายเปิดงานระดับทั้งโรงเรียนตาม `DEPARTMENT_ACCESS` ใน `api/src/shared/departments.ts` (หน้าเว็บมีสำเนาที่ `web/src/lib/utils/departments.ts` ใช้แค่จัดเมนู — API เป็นตัวตรวจจริง และ `web/test/api-contract.test.ts` ตรวจว่าตรงกัน):

| ฝ่าย | ได้เพิ่ม |
|---|---|
| บริหารงานวิชาการ (`ACADEMIC`) | นักเรียนเสี่ยง มส. ทั้งโรงเรียน (`/at-risk`) |
| บริหารทั่วไป (`GENERAL`) | นักเรียนเสี่ยง มส. ทั้งโรงเรียน + เครื่องสแกนหน้าที่ประตู (`POST /api/face/scan`, `GET /api/face/check-ins`) |
| บริหารงานบุคคล (`PERSONNEL`), บริหารงานแผนและงบประมาณ (`BUDGET`) | ยังไม่มีเมนูเฉพาะ |

ครูที่ไม่ได้อยู่ฝ่ายที่มีสิทธิ์เห็นนักเรียนเสี่ยง มส. เฉพาะห้องที่ตัวเองเป็นครูประจำชั้น · ฝ่ายอ่านใหม่ทุก request (เปลี่ยนแล้วมีผลทันที ไม่ต้องล็อกอินใหม่)

สิทธิ์ถูกตรวจที่ API (`api/src/shared/auth.ts`) ไม่ใช่แค่ซ่อนปุ่มในหน้าเว็บ
ครูประจำชั้นลบนักเรียนได้เฉพาะคนที่ยังไม่มีประวัติการเช็คชื่อ (ลบนักเรียน = ประวัติหายด้วย) — ถ้ามีแล้วต้องให้แอดมินลบ

## ประวัติการแก้ไข (audit log)

แอดมินดูได้ที่ `/admin/logs` (กรองตามประเภท/ห้อง) — เก็บในตาราง `AuditLog` ไม่มี foreign key จึงอยู่ต่อแม้ข้อมูลที่อ้างถึงถูกลบ

- **การเช็คชื่อ:** ครั้งแรก = จำนวน มา/สาย/ขาด/ลา + รายชื่อคนที่ไม่ได้ "มา" · แก้ไข = รายคนว่าเปลี่ยนจากอะไรเป็นอะไร (บันทึกซ้ำโดยไม่เปลี่ยนอะไร = ไม่เก็บ)
- เพิ่ม/แก้/ลบ นักเรียน ห้อง ครู รายวิชา คาบเรียน, ตั้ง PIN ใหม่, นำเข้า Excel, เปลี่ยนชื่อ/โลโก้โรงเรียน
- บันทึกใน transaction เดียวกับการแก้ไข — ถ้าแก้ไม่สำเร็จ log ก็ไม่ถูกเขียน

## ข้อความ error

API ตอบ error เป็น `{ message }` ภาษาไทยเสมอ: ข้อมูลไม่ผ่านการตรวจ → บอกชื่อช่อง (เช่น "กรุณากรอกอีเมล", "แถวที่ 4: รหัสยาวเกิน 30 ตัวอักษร"), วันที่ที่ไม่มีจริง (2026-02-31) → "วันที่ไม่ถูกต้อง", ช่วงวันที่รายงานเกิน 366 วัน → 400 · error ที่ไม่คาดคิด → ข้อความกลางๆ ส่วนรายละเอียดจริงอยู่ใน log ของ server เท่านั้น
รูปที่อัปโหลด (โปรไฟล์/นักเรียน/โลโก้) ตรวจจากเนื้อไฟล์ (magic bytes) ว่าเป็น PNG/JPEG/WebP จริง ไม่เชื่อชนิดไฟล์ที่เบราว์เซอร์ส่งมา

## API

| Method | Path | สิทธิ์ |
|---|---|---|
| POST | `/api/auth/login` `{email, password}` | - (แอดมิน) |
| POST | `/api/auth/pin` `{teacherId, pin}` | - (ครู) |
| POST | `/api/auth/pin/change` `{currentPin, newPin}` | ครู |
| POST | `/api/auth/password/change` `{currentPassword, newPassword}` | แอดมิน |
| GET | `/api/auth/me` | login |
| GET | `/api/schedule` | สาธารณะ (รายชื่อครูมีแค่ id + ชื่อ) |
| GET | `/api/public/search?q=` | สาธารณะ — นักเรียน (ชื่อ/นามสกุล/รหัส, สูงสุด 30) + ห้อง |
| GET | `/api/public/students/:id?from=&to=` | สาธารณะ — การเช็คชื่อรายคาบของนักเรียนในช่วงวันที่ |
| GET | `/api/public/classrooms/:id?date=` | สาธารณะ — นักเรียนทั้งห้อง + การเช็คชื่อทุกคาบของวันนั้น |
| GET | `/api/public/classrooms/:id/report-image?date=&v=&page=&preview=1` | สาธารณะ — หน้าหนึ่งของรายงานรายวันเป็น PNG (ให้ LINE ดึง; เก็บไว้ในหน่วยความจำ 1 ชั่วโมง) |
| GET | `/api/students?classroomId=` | login |
| POST, PATCH, DELETE | `/api/students[/:id]` | ครูประจำชั้น / แอดมิน |
| POST, DELETE | `/api/classrooms[/:id]` | แอดมิน |
| PATCH | `/api/classrooms/:id` | ครูประจำชั้น (ชื่อ/ระดับ/สถานที่) / แอดมิน (รวมครูประจำชั้น) |
| POST, PATCH, DELETE | `/api/teachers[/:id]` | แอดมิน (POST ต้องส่ง `pin` 4 หลัก; `departments: [{department, isHead}]` = ฝ่ายของครู) |
| PUT | `/api/teachers/:id/pin` `{pin}` | แอดมิน |
| GET | `/api/subjects` | login |
| POST, PATCH, DELETE | `/api/subjects[/:id]` `{grade, code, name}` | แอดมิน — รหัสวิชาซ้ำไม่ได้ในระดับชั้นเดียวกัน |
| POST | `/api/import/students` `{rows:[{classroomId, number, code, prefix, firstName, lastName}]}` | แอดมิน — upsert ตามรหัสนักเรียน, แถวผิด 1 แถว = ไม่บันทึกทั้งชุด |
| POST | `/api/import/subjects` `{rows:[{grade, code, name}]}` | แอดมิน — upsert ตามชั้น + รหัสวิชา |
| GET | `/api/attendance?date=YYYY-MM-DD` | login (ทุกห้องของวันนั้น) |
| PUT | `/api/attendance` `{classroomId, date, period, subjectCode, records}` | ครู — 1 รายการต่อห้อง/วัน/คาบ, บันทึกซ้ำ = แก้ไข |
| GET | `/api/audit-logs?category=&classroomId=&before=` | แอดมิน — ใหม่สุดก่อน ทีละ 50, `before` = `nextCursor` ของหน้าก่อน |
| GET | `/api/face/enrollments?classroomId=` | ครูประจำชั้น / แอดมิน — ใครลงทะเบียนใบหน้าแล้ว (และใครต้องถ่ายใหม่เพราะโมเดลเก่า) |
| PUT, DELETE | `/api/face/students/:studentId` `{model, descriptors, consent}` | ครูประจำชั้น / แอดมิน — ต้อง `consent: true` |
| GET | `/api/face/teacher-enrollments` | ครู (ของตัวเอง) / แอดมิน (ทุกคน) |
| PUT, DELETE | `/api/face/teachers/:teacherId` | ครูคนนั้นเอง / แอดมิน |
| POST | `/api/face/scan` `{model, descriptor}` | ครูฝ่ายบริหารทั่วไป / แอดมิน — บันทึกมาถึงวันละครั้ง |
| GET | `/api/face/check-ins?date=&classroomId=` | ครูฝ่ายบริหารทั่วไป / แอดมิน |
| GET | `/api/reports/at-risk?from=&to=&grade=&classroomId=&minSessions=` | ครู (ทั้งโรงเรียนถ้าอยู่ฝ่ายวิชาการ/ทั่วไป ไม่งั้นเฉพาะห้องที่ปรึกษา) / แอดมิน |
| POST | `/api/line/webhook` | LINE เท่านั้น (ตรวจ `x-line-signature`) |
| GET | `/api/line/status` | ครู / แอดมิน — `{enabled, bot: {basicId, displayName}}` |
| POST | `/api/line/bind-codes` `{classroomId}` | ครูที่ปรึกษา / แอดมิน — รหัสผูกกลุ่ม 6 ตัว อายุ 10 นาที |
| GET | `/api/line/groups?classroomId=` | ครูที่ปรึกษา / แอดมิน |
| DELETE | `/api/line/groups/:groupId` | ครูที่ปรึกษา / แอดมิน — ยกเลิกการผูก (บอทยังอยู่ในกลุ่ม) |

การเช็คชื่อเก็บเป็น "รอบ" ต่อห้อง + วัน + คาบ (`AttendanceSession`) พร้อมรหัสวิชาที่ครูกรอกและผู้บันทึก ไม่ผูกกับตารางสอน
นำเข้าจาก Excel (แอดมิน, `/admin/import`): อ่านไฟล์ .xlsx ในเบราว์เซอร์ (`read-excel-file`) → `src/lib/utils/room-excel-import.ts` หาแถวหัวตาราง (ชื่อคอลัมน์ไทย/อังกฤษ), จับคู่ห้อง ("4/1" = "ม.4/1"), แยก "ชื่อ-สกุล" เป็นคำนำหน้า/ชื่อ/นามสกุล → แสดงตัวอย่าง (ใหม่/อัปเดต/ย้ายห้อง/ผิดพลาด) → ส่งเฉพาะแถวที่ถูกต้อง · ไม่ลบข้อมูลเดิม
รายวิชา (`Subject`) แยกตามระดับชั้น ม.1–ม.6 — หน้าเช็คชื่อแนะนำรหัสวิชาของระดับชั้นของห้องและแสดงชื่อวิชา แต่พิมพ์รหัสที่ไม่มีในรายการก็บันทึกได้

## ยังไม่มี

- หน้าตารางเรียน/ตารางสอน (เอาออกจากเว็บไปก่อน — ข้อมูล `ScheduleSlot` และ `GET /api/schedule` ยังอยู่)
- ตัวนับ IP ที่ใส่ผิดเก็บในหน่วยความจำ (รีเซ็ตเมื่อ restart, ใช้ได้กับ 1 instance)
- API สรุปการมาเรียน (จำนวน มา/สาย/ขาด/ลา + %) ให้หน้าเว็บกับ PDF ใช้ตัวเลขชุดเดียวกัน — ตอนนี้หน้าเว็บนับเองใน `web/src/lib/utils/attendance.ts`

## สแกนหน้าเข้าโรงเรียน (ต้นแบบ)

- `/face/enroll` — ครูที่ปรึกษา/แอดมินถ่ายหน้านักเรียน 3 รูป; เบราว์เซอร์หาใบหน้าด้วย YuNet แล้วคำนวณค่าจดจำใบหน้าด้วย SFace (OpenCV Zoo, รันด้วย `onnxruntime-web`) แล้วส่งเฉพาะตัวเลข 128 ค่าต่อรูป (ยาว 1) ไปเก็บใน `FaceProfile` พร้อมชื่อโมเดล (`model`) — ไม่ส่ง/ไม่เก็บรูป · โปรไฟล์ที่ทำด้วยโมเดลอื่น (เช่น `face-api` เดิม) จะไม่ถูกใช้จับคู่ และหน้าลงทะเบียนขึ้นป้ายให้ถ่ายใหม่
- ครูก็ลงทะเบียนหน้าได้ (`TeacherFaceProfile`; ครูลงได้เฉพาะหน้าตัวเอง แอดมินลงให้ทุกคน) สแกนที่เครื่องเดียวกัน บันทึกเป็น `TeacherCheckIn`
- `/face/scan` — เครื่องที่ประตู (ล็อกอินบัญชีครูฝ่ายบริหารทั่วไป/แอดมิน) สแกนต่อเนื่อง ส่งค่าใบหน้าไป `POST /api/face/scan` → เซิร์ฟเวอร์หาคนที่ใกล้ที่สุด (ระยะแบบยุคลิดของเวกเตอร์ยาว 1 < `FACE_MATCH_THRESHOLD`, ค่าเริ่ม 1.0 = cosine 0.5; ถ้าคนที่ 2 ใกล้พอๆ กันจะไม่เดา) แล้วบันทึก `GateCheckIn` วันละครั้ง — หลังเวลาเริ่มคาบโฮมรูม = สาย
- ไฟล์โมเดล YuNet (MIT, 0.2 MB) + SFace (Apache-2.0, 37 MB) commit ไว้ที่ `web/static/face-models` (ที่มา/SHA-256 ใน README ของโฟลเดอร์นั้น); เอนจิน `.wasm` ของ onnxruntime (~15 MB) Vite ใส่ใน build ให้เอง — เสิร์ฟจากเว็บเดียวกัน, CSP เพิ่มแค่ `'wasm-unsafe-eval'` (ให้คอมไพล์ WebAssembly ได้ ไม่เปิด JS eval)
- ผลทดสอบบน LFW (จำลองหน้าประตู ลงทะเบียน 3 รูป/คน): threshold 1.0 จำได้ 98.7% คนนอกหลุด 0.7% (face-api เดิมที่คนนอกหลุด ≤1% จำได้แค่ 59.8%)
- ยังไม่มี: ตรวจจับการใช้รูปถ่าย/วิดีโอหลอก (liveness), การเติมผลไปที่การเช็คชื่อคาบโฮมรูม, เอกสารความยินยอมตาม PDPA (ตอนนี้เป็นแค่ช่องติ๊กยืนยัน + บันทึกในประวัติการแก้ไข)
