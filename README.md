# ระบบเช็คชื่อนักเรียน

| โฟลเดอร์ | Stack | Port |
|---|---|---|
| `api/` | Bun + Elysia + Prisma 7 + PostgreSQL | 3000 (`/api/*`) |
| `web/` | SvelteKit + Tailwind | 5173 (proxy `/api` → 3000) |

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
ตอน start จะรัน `prisma migrate deploy` และใส่ข้อมูลตัวอย่างเฉพาะเมื่อฐานข้อมูลยังว่าง
service `web` ผูกกับ GitHub branch `main` — push แล้ว deploy อัตโนมัติ

## สิทธิ์

| บทบาท | ทำได้ |
|---|---|
| ไม่ได้เข้าสู่ระบบ | หน้าแรก `/` = ค้นหานักเรียน/ห้อง แล้วดูรายงานการเช็คชื่อ (`/report/student/:id`, `/report/room/:id`) — เปิดให้ทุกคน ไม่จำกัด |
| ครู | เช็คชื่อได้ทุกห้อง (เลือกห้อง → คาบ → กรอกรหัสวิชาเอง), ดูรายชื่อนักเรียนทุกห้อง, เพิ่ม/แก้/ลบนักเรียนและแก้ข้อมูลห้อง **เฉพาะห้องที่เป็นครูประจำชั้น** |
| แอดมิน | ทุกอย่าง + เพิ่ม/ลบห้อง, กำหนดครูประจำชั้น, จัดการครู, จัดการรายชื่อนักเรียนทุกห้อง, จัดการรายวิชาของแต่ละระดับชั้น |

สิทธิ์ถูกตรวจที่ API (`api/src/auth.ts`) ไม่ใช่แค่ซ่อนปุ่มในหน้าเว็บ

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

การเช็คชื่อเก็บเป็น "รอบ" ต่อห้อง + วัน + คาบ (`AttendanceSession`) พร้อมรหัสวิชาที่ครูกรอกและผู้บันทึก ไม่ผูกกับตารางสอน
นำเข้าจาก Excel (แอดมิน, `/admin/import`): อ่านไฟล์ .xlsx ในเบราว์เซอร์ (`read-excel-file`) → `src/lib/excel-import.ts` หาแถวหัวตาราง (ชื่อคอลัมน์ไทย/อังกฤษ), จับคู่ห้อง ("4/1" = "ม.4/1"), แยก "ชื่อ-สกุล" เป็นคำนำหน้า/ชื่อ/นามสกุล → แสดงตัวอย่าง (ใหม่/อัปเดต/ย้ายห้อง/ผิดพลาด) → ส่งเฉพาะแถวที่ถูกต้อง · ไม่ลบข้อมูลเดิม
รายวิชา (`Subject`) แยกตามระดับชั้น ม.1–ม.6 — หน้าเช็คชื่อแนะนำรหัสวิชาของระดับชั้นของห้องและแสดงชื่อวิชา แต่พิมพ์รหัสที่ไม่มีในรายการก็บันทึกได้

## ยังไม่มี

- หน้าตารางเรียน/ตารางสอน (เอาออกจากเว็บไปก่อน — ข้อมูล `ScheduleSlot` และ `GET /api/schedule` ยังอยู่)
- เช็คชื่อย้อนหลังจากหน้าเว็บ (API รองรับ `date` แล้ว แต่ UI ใช้วันนี้อย่างเดียว)
- ตัวนับ IP ที่ใส่ผิดเก็บในหน่วยความจำ (รีเซ็ตเมื่อ restart, ใช้ได้กับ 1 instance)
