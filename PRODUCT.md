# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Teachers** take attendance for any classroom, period by period, on a mix of devices (phones, tablets, laptops/classroom PCs — every size must work well). Homeroom teachers also manage their room's student list and room details.
- **Admin** (school office) manages classrooms, homeroom assignments, teachers and their 4-digit PINs, per-grade subject lists, and bulk Excel imports.
- **Parents and students** open the public report pages without signing in to look up a student's attendance or a room's day.

## Product Purpose

A school's attendance register for a Thai secondary school (ม.1–ม.6). Teachers record each period's attendance per room (มา / สาย / ขาด / ลา) with a subject code; the record is then visible to parents and students. Success: a teacher checks a full room in seconds, and a parent finds their child's record without help.

## Positioning

Room-first, period-by-period attendance: any teacher picks a room, the current period is preselected, types the subject code, and saves — with the result immediately public as a per-student and per-room report.

## Operating Context

- Teachers work in the classroom at the start of a period, often standing, on whatever device they have.
- Teachers sign in by picking their name and entering a 4-digit PIN the admin set; the device stays signed in ~180 days. Admin signs in with email + password.
- Periods: 7 per day (08:30–15:30, lunch 12:00–13:00). Subjects are listed per grade by the admin; teachers can still type any code.
- Public reports need no account and have no restriction.

## Capabilities and Constraints

- SvelteKit 2 (Svelte 5) + Tailwind v4 web app; Elysia + Prisma + PostgreSQL API; deployed on Railway as one service.
- UI language: Thai. Fonts in use: Pridi (display), Sarabun (body), JetBrains Mono (codes/times).
- Excel (.xlsx) import of students and subjects with preview; no deletion through import.
- Timetable data exists in the database but the timetable page is intentionally removed for now.

## Brand Commitments

- School name shown: "โรงเรียนตัวอย่างวิทยา"; product name "เช็คชื่อ".
- Palette (Dec 2026, user-supplied): primary #F3D9DA, secondary #D89AA0, accent #7A3B41, neutral #FBF4F2 — wine sidebar, dusty-rose primary action on a warm off-white page; layout still follows the earlier CRM-dashboard reference (dark sidebar, white cards). Absent and danger use red so they never read as the brand pink. See DESIGN.md.

## Evidence on Hand

- Real attendance data in production (sessions, students, teachers). No testimonials, metrics, or marketing claims exist; do not invent any.

## Product Principles

1. Fast at the moment of use: the attendance flow is the product; every other screen serves it.
2. Readable for everyone: comfortable text size and large tap targets on every device (the user found the previous UI too small).
3. Public by default: reports are open to anyone, so they must be self-explanatory without training.
4. Convenience over ceremony: minimal sign-in friction; security only as strict as the school needs.

## Accessibility & Inclusion

- General readability complaint: larger base type, larger controls, strong contrast across all ages. Thai script needs generous line height.
