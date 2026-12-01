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
- แอดมิน: `admin@school.ac.th` / `admin1234`
- ครู: อีเมลครูใน seed เช่น `somsri@school.ac.th` / `teacher1234`

## เดโม (ไม่ต้องมี server)

`npm run build:demo` ใน `web/` แล้วตามด้วย `node scripts/to-artifact.mjs` จะได้ `web/build-demo/artifact.html` ไฟล์เดียว ใช้ backend จำลองในเบราว์เซอร์ (`src/lib/demo-api.ts`) และ hash routing

## สิทธิ์

| บทบาท | ทำได้ |
|---|---|
| ไม่ได้เข้าสู่ระบบ | ดู/ค้นหาตารางเรียน (`GET /api/schedule`) |
| ครู | เช็คชื่อเฉพาะคาบที่ตัวเองสอน, ดูนักเรียน/สถิติของห้องที่ประจำชั้นหรือที่สอน, เพิ่ม/แก้/ลบนักเรียนและแก้ข้อมูลห้อง **เฉพาะห้องที่เป็นครูประจำชั้น** |
| แอดมิน | ทุกอย่าง + เพิ่ม/ลบห้อง, กำหนดครูประจำชั้น, จัดการครู |

สิทธิ์ถูกตรวจที่ API (`api/src/auth.ts`) ไม่ใช่แค่ซ่อนปุ่มในหน้าเว็บ

## API

| Method | Path | สิทธิ์ |
|---|---|---|
| POST | `/api/auth/login` | - |
| GET | `/api/auth/me` | login |
| GET | `/api/schedule` | สาธารณะ |
| GET | `/api/students?classroomId=` | ครู (ห้องที่เกี่ยวข้อง) / แอดมิน |
| POST, PATCH, DELETE | `/api/students[/:id]` | ครูประจำชั้น / แอดมิน |
| POST, DELETE | `/api/classrooms[/:id]` | แอดมิน |
| PATCH | `/api/classrooms/:id` | ครูประจำชั้น (ชื่อ/ระดับ/สถานที่) / แอดมิน (รวมครูประจำชั้น) |
| POST, PATCH, DELETE | `/api/teachers[/:id]` | แอดมิน |
| GET | `/api/attendance?from=YYYY-MM-DD&to=YYYY-MM-DD` | ครู (ห้องที่เกี่ยวข้อง) / แอดมิน |
| PUT | `/api/attendance` `{slotId, date, records}` | ครูผู้สอนคาบนั้น / แอดมิน |

## ยังไม่มี

- หน้าจัดการตารางสอน (ตอนนี้มาจาก seed เท่านั้น)
- เช็คชื่อย้อนหลังจากหน้าเว็บ (API รองรับ `date` แล้ว แต่ UI ใช้วันนี้อย่างเดียว)
- Rate limit หน้า login, refresh token
