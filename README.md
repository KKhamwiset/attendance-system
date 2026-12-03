# ระบบเช็คชื่อนักเรียน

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

เปิด http://localhost:5173

## Test

```powershell
cd api; bun test
```

ใช้ฐานข้อมูลแยก (ชื่อเดียวกับใน `DATABASE_URL` + `_test` หรือกำหนดเองด้วย `TEST_DATABASE_URL`) — สร้างตาราง/ล้างข้อมูลให้เอง ไม่แตะข้อมูล dev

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

## รายงาน PDF (กำลังทำ)

`api/pdf/render.py` รับชื่อ template ทาง argv และข้อมูลรายงานเป็น JSON ทาง stdin แล้วเขียน PDF ออกทาง stdout — API จะเป็นคนเรียก (ยังไม่ได้ต่อ ดู "ยังไม่มี")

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
  samples/                            # ข้อมูลตัวอย่างไว้ลอง render ตั้งชื่อตามรูปข้อมูล: student-range, room-day (ใช้กับทั้ง room-daily-letter และ room-teaching-survey), room-range
```

- ข้อมูลนักเรียน (`student-range.json`): `{ school: { name, logo }, subjects, fromDate, toDate, student, records }` (ไม่ใช้ชื่อ `from` เพราะเป็นคำสงวนของ Jinja)
- ข้อมูลห้องวันเดียว (`room-day.json`): `{ school, subjects, date, classroom, students, sessions }` — `sessions[].records` เป็น `{ studentId: status }` คนที่ไม่มีสถานะแสดง `–`, `sessions[].recordedBy` = ครูผู้สอน (ขึ้นในหมายเหตุใต้ตารางคู่กับรหัสและชื่อวิชาของแต่ละคาบ) · โฮมรูม = คาบ `0` รหัสวิชา `HOMEROOM`: รายงานห้องแยกเป็นคอลัมน์ "โฮมรูม" หน้า "คาบที่" และหมายเหตุขึ้นครูประจำชั้น, รายงานนักเรียนแสดงคาบเป็น "โฮมรูม" ไม่มีรหัสวิชา
- แบบสำรวจ (`room-teaching-survey`): ข้อมูลชุดเดียวกับรายงานห้อง ใช้ `students[].code` เป็นเลขประจำตัว, `classroom.homeroomTeachers` (รายชื่อ) ลงชื่อครูประจำชั้นในกล่องหมายเหตุขวาล่าง (มีช่องลงชื่ออย่างน้อย 2 ช่อง ขาดชื่อเว้นเป็นเส้นจุด), เพิ่ม `lunchAfterPeriod` ได้ (ค่าเริ่มต้น 4) · ไม่มีโฮมรูมเหมือนฟอร์มกระดาษ (คาบ `0` ในข้อมูลถูกข้าม) · แสดงชั่วโมงที่ ๑–๗ เสมอ (มากกว่านั้นถ้ามีคาบเกิน) · เครื่องหมาย `✓` มา (ฟอนต์ DejaVu Sans เพราะฟอนต์ไทยไม่มี ✓) `ส` สาย `ข` ขาด `ล` ลา, ช่องว่าง = คาบนั้นไม่ได้เช็คชื่อ, `–` = เช็คแล้วแต่นักเรียนคนนั้นไม่มีสถานะ
- ข้อมูลสรุปห้อง (`room-range.json`): `{ school, fromDate, toDate, classroom, students: [{ number, prefix, firstName, lastName, counts: { present, late, absent, leave } }] }` — API นับมาให้แล้ว (template แค่บวกคอลัมน์ "รวม" กับแถว "รวมทั้งห้อง") · ทุกคนเป็น 0 = เขียนว่ายังไม่มีการเช็คชื่อ
- `subjects` = `{ รหัสวิชา: ชื่อวิชา }` ใช้ทำตารางรหัสวิชาท้ายรายงาน (เฉพาะรหัสที่อยู่ในรายงาน) · รหัสที่ไม่มีชื่อ หรือไม่ส่ง `subjects` มาเลย แสดง `–`
- `school.logo` เป็น `data:` URI หรือ `null` — WeasyPrint ถูกล็อกให้โหลดได้แค่ `data:` (ไม่ไปเปิด URL/ไฟล์บนเซิร์ฟเวอร์) และ Jinja เปิด `autoescape`
- รูปแบบหนังสือราชการ (หนังสือภายนอก): A4 ขอบแคบกว่าระเบียบ (บน 1.2 / ขวา-ล่าง-ซ้าย 1.5 ซม. เหลือกว้าง 18 ซม.), ตัวอักษร 14pt (ตาราง 12–12.5pt), หัวข้อตัวหนา, เลขไทยทั้งฉบับ, เลขหน้า `- ๒ -` เริ่มหน้าสอง · ไม่มีส่วนลงนามท้ายหนังสือ · เลขที่หนังสือเว้นเป็นเส้นจุดให้เขียนมือ · วันที่ของหนังสือ = วันที่พิมพ์ (เวลาไทย) · ตารางรายห้องแยกคอลัมน์ คำนำหน้า / ชื่อ / นามสกุล กว้างพอดีชื่อที่ยาวที่สุดแล้วจัดกึ่งกลาง (แบบ AutoFit ของ Word) · เกิน 18 ซม. เมื่อไหร่ คาบหดก่อน (ต่ำสุด 0.85 ซม.) แล้วชื่อหยุดที่ 2.5 ซม. นามสกุลยาวเกินจึงขึ้นบรรทัดใหม่ ไม่ล้นกระดาษ
- ตอนนี้ใช้ตราโรงเรียน (`school.logo`) ตรงตำแหน่งครุฑ — ถ้าจะใช้ครุฑต้องใส่ไฟล์ครุฑมาตรฐานของหน่วยงานเอง
- filter ใน `render.py`: `thai_date` (`3 ธ.ค. 2569`), `thai_date_full` (`3 ธันวาคม 2569`), `thai_digits` (`2569` → `๒๕๖๙`), `thai_weekday` (`2026-12-03` → `พฤหัสบดี`), `fit_width(pt=12)` (ความกว้างคอลัมน์ ซม. ที่พอดีข้อความยาวสุด ประมาณจากจำนวนตัวอักษรที่ไม่ใช่สระบน/ล่าง × 0.27 ซม.)
- ฟอนต์ Laksaman จาก `fonts-thai-tlwg` ใน Docker image (TLWG ทำมาจาก TH Sarabun PSK)

WeasyPrint ต้องใช้ Pango ซึ่งไม่มีบน Windows — ลองใน Docker stage `pdf` (Python อยู่ที่ `/opt/pdf/bin/python`):

```powershell
docker build --target pdf -t attendance-pdf .
```

```powershell
docker run --rm -v "${PWD}/api/pdf:/pdf" attendance-pdf sh -c "/opt/pdf/bin/python /pdf/render.py student-attendance-letter < /pdf/samples/student-range.json > /pdf/out/student-attendance-letter.pdf"
```

ใช้ `sh -c "..."` เพราะ PowerShell 5.1 ไม่รองรับ `<` และ `>` ของมันแปลงไบต์ PDF เป็นข้อความจนไฟล์เสีย · ไฟล์ทดลองอยู่ใน `api/pdf/out/` (ไม่ commit)

## สิทธิ์

| บทบาท | ทำได้ |
|---|---|
| ไม่ได้เข้าสู่ระบบ | หน้าแรก `/` = ค้นหานักเรียน/ห้อง แล้วดูรายงานการเช็คชื่อ (`/report/student/:id`, `/report/room/:id`) — เปิดให้ทุกคน ไม่จำกัด |
| ครู | เช็คชื่อได้ทุกห้อง (เลือกห้อง → คาบ → กรอกรหัสวิชาเอง), ดูรายชื่อนักเรียนทุกห้อง, เพิ่ม/แก้/ลบนักเรียนและแก้ข้อมูลห้อง **เฉพาะห้องที่เป็นครูประจำชั้น** |
| แอดมิน | ทุกอย่าง + เพิ่ม/ลบห้อง, กำหนดครูประจำชั้น, จัดการครู, จัดการรายชื่อนักเรียนทุกห้อง, จัดการรายวิชาของแต่ละระดับชั้น |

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
| GET | `/api/students?classroomId=` | login |
| POST, PATCH, DELETE | `/api/students[/:id]` | ครูประจำชั้น / แอดมิน |
| POST, DELETE | `/api/classrooms[/:id]` | แอดมิน |
| PATCH | `/api/classrooms/:id` | ครูประจำชั้น (ชื่อ/ระดับ/สถานที่) / แอดมิน (รวมครูประจำชั้น) |
| POST, PATCH, DELETE | `/api/teachers[/:id]` | แอดมิน (POST ต้องส่ง `pin` 4 หลัก) |
| PUT | `/api/teachers/:id/pin` `{pin}` | แอดมิน |
| GET | `/api/subjects` | login |
| POST, PATCH, DELETE | `/api/subjects[/:id]` `{grade, code, name}` | แอดมิน — รหัสวิชาซ้ำไม่ได้ในระดับชั้นเดียวกัน |
| POST | `/api/import/students` `{rows:[{classroomId, number, code, prefix, firstName, lastName}]}` | แอดมิน — upsert ตามรหัสนักเรียน, แถวผิด 1 แถว = ไม่บันทึกทั้งชุด |
| POST | `/api/import/subjects` `{rows:[{grade, code, name}]}` | แอดมิน — upsert ตามชั้น + รหัสวิชา |
| GET | `/api/attendance?date=YYYY-MM-DD` | login (ทุกห้องของวันนั้น) |
| PUT | `/api/attendance` `{classroomId, date, period, subjectCode, records}` | ครู — 1 รายการต่อห้อง/วัน/คาบ, บันทึกซ้ำ = แก้ไข |
| GET | `/api/audit-logs?category=&classroomId=&before=` | แอดมิน — ใหม่สุดก่อน ทีละ 50, `before` = `nextCursor` ของหน้าก่อน |

การเช็คชื่อเก็บเป็น "รอบ" ต่อห้อง + วัน + คาบ (`AttendanceSession`) พร้อมรหัสวิชาที่ครูกรอกและผู้บันทึก ไม่ผูกกับตารางสอน
นำเข้าจาก Excel (แอดมิน, `/admin/import`): อ่านไฟล์ .xlsx ในเบราว์เซอร์ (`read-excel-file`) → `src/lib/utils/room-excel-import.ts` หาแถวหัวตาราง (ชื่อคอลัมน์ไทย/อังกฤษ), จับคู่ห้อง ("4/1" = "ม.4/1"), แยก "ชื่อ-สกุล" เป็นคำนำหน้า/ชื่อ/นามสกุล → แสดงตัวอย่าง (ใหม่/อัปเดต/ย้ายห้อง/ผิดพลาด) → ส่งเฉพาะแถวที่ถูกต้อง · ไม่ลบข้อมูลเดิม
รายวิชา (`Subject`) แยกตามระดับชั้น ม.1–ม.6 — หน้าเช็คชื่อแนะนำรหัสวิชาของระดับชั้นของห้องและแสดงชื่อวิชา แต่พิมพ์รหัสที่ไม่มีในรายการก็บันทึกได้

## ยังไม่มี

- หน้าตารางเรียน/ตารางสอน (เอาออกจากเว็บไปก่อน — ข้อมูล `ScheduleSlot` และ `GET /api/schedule` ยังอยู่)
- เช็คชื่อย้อนหลังจากหน้าเว็บ (API รองรับ `date` แล้ว แต่ UI ใช้วันนี้อย่างเดียว)
- ตัวนับ IP ที่ใส่ผิดเก็บในหน่วยความจำ (รีเซ็ตเมื่อ restart, ใช้ได้กับ 1 instance)
- รายงาน PDF: route ใน API ที่เรียก `render.py` และปุ่มดาวน์โหลดในหน้ารายงาน
- API สรุปการมาเรียน (จำนวน มา/สาย/ขาด/ลา + %) ให้หน้าเว็บกับ PDF ใช้ตัวเลขชุดเดียวกัน — ตอนนี้หน้าเว็บนับเองใน `web/src/lib/utils/attendance.ts`
