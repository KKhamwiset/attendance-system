import { prisma, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireAdmin, requireSignedIn, requireUser, type AuthUser } from '../../shared/auth';
import { askClaude, askClaudeJson, isAiEnabled } from '../../shared/ai';
import { readImageUpload } from '../../shared/images';
import { DashboardService, bangkokTodayKey } from '../dashboard/service';
import { BudgetService, DEPARTMENT_LABELS } from '../budget/service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The overview without ids or student names: what the AI needs to talk about the school, and no more. */
async function schoolSnapshot(user: AuthUser) {
	const overview = await DashboardService.overview(user);
	return {
		...overview,
		rooms: overview.rooms.map(({ id: _id, ...room }) => room),
		atRisk: {
			...overview.atRisk,
			top: overview.atRisk.top.map((entry, index) => ({
				student: `นักเรียนคนที่ ${index + 1}`,
				classroom: entry.classroom,
				worstRate: entry.worstRate,
				absentCount: entry.absentCount,
				lateCount: entry.lateCount
			}))
		}
	};
}

async function readImage(file: File) {
	const { bytes, mimeType } = await readImageUpload(file);
	return { mimeType, base64: Buffer.from(bytes).toString('base64') };
}

export abstract class AiService {
	static status(user: AuthUser | null) {
		requireSignedIn(user);
		return { enabled: isAiEnabled() };
	}

	static async brief(user: AuthUser | null) {
		const admin = requireAdmin(user);
		const snapshot = await schoolSnapshot(admin);
		const text = await askClaude({
			system: 'คุณเขียนสรุปประจำวันให้ผู้อำนวยการโรงเรียน',
			prompt: `ข้อมูลโรงเรียนวันนี้ (JSON จากระบบ):\n${JSON.stringify(snapshot)}\n\nเขียนสรุป 5-8 บรรทัด: ตัวเลขสำคัญของวันนี้ เรื่องที่ผิดปกติหรือต้องรีบดู แล้วปิดด้วย "ควรทำก่อน" 3 ข้อ แต่ละข้อบอกว่าฝ่ายไหนหรือใครรับผิดชอบ ถ้ายังไม่มีการเช็คชื่อหรือข้อมูลยังว่าง ให้บอกตรงๆ`,
			effort: 'medium'
		});
		return { text };
	}

	static async ask(user: AuthUser | null, question: string) {
		const admin = requireAdmin(user);
		const snapshot = await schoolSnapshot(admin);
		const text = await askClaude({
			system: 'คุณตอบคำถามผู้บริหารจากข้อมูลโรงเรียนที่ได้รับเท่านั้น ถ้าคำถามต้องใช้ข้อมูลที่ไม่มีอยู่ ให้บอกว่าข้อมูลนี้ยังไม่มีในระบบ',
			prompt: `ข้อมูลโรงเรียนวันนี้ (JSON):\n${JSON.stringify(snapshot)}\n\nคำถาม: ${question}`,
			effort: 'low'
		});
		return { text };
	}

	static async summarizeDocument(user: AuthUser | null, documentText: string) {
		requireUser(user);
		const departments = Object.values(DEPARTMENT_LABELS).join(', ');
		const text = await askClaude({
			system: 'คุณช่วยงานสารบรรณ อ่านหนังสือราชการแล้วสรุปให้ผู้บริหารสั่งการได้เร็ว',
			prompt: `สรุปหนังสือราชการนี้:\n1) สาระสำคัญ ไม่เกิน 3 บรรทัด\n2) สิ่งที่โรงเรียนต้องทำ\n3) กำหนดส่งหรือวันสำคัญ (ถ้ามี)\n4) เสนอฝ่ายที่รับผิดชอบ เลือกจาก: ${departments} พร้อมเหตุผล 1 บรรทัด\n\nหนังสือ:\n${documentText}`,
			effort: 'low'
		});
		return { text };
	}

	static async lessonPlan(user: AuthUser | null, body: { subject: string; grade: number; topic: string; minutes?: number }) {
		requireUser(user);
		const text = await askClaude({
			system: 'คุณช่วยครูร่างแผนการจัดการเรียนรู้ตามหลักสูตรแกนกลางการศึกษาขั้นพื้นฐาน',
			prompt: `ร่างแผนการจัดการเรียนรู้ 1 คาบ (${body.minutes ?? 50} นาที) วิชา ${body.subject} ชั้นมัธยมศึกษาปีที่ ${body.grade} เรื่อง "${body.topic}" แบบ Active Learning มี: จุดประสงค์ (K, P, A), ขั้นนำ ขั้นสอน ขั้นสรุป พร้อมเวลาแต่ละขั้น, สื่อ/อุปกรณ์, การวัดและประเมินผล`,
			effort: 'medium'
		});
		return { text };
	}

	static async exam(user: AuthUser | null, body: { content: string; count?: number }) {
		requireUser(user);
		const text = await askClaude({
			system: 'คุณช่วยครูออกข้อสอบที่วัดตรงตัวชี้วัด ภาษาเหมาะกับนักเรียนมัธยม',
			prompt: `ออกข้อสอบปรนัย 4 ตัวเลือก จำนวน ${body.count ?? 5} ข้อ จากตัวชี้วัด/เนื้อหานี้:\n${body.content}\n\nทุกข้อบอกเฉลย เหตุผลสั้นๆ และระดับความยาก (ง่าย/กลาง/ยาก)`,
			effort: 'medium'
		});
		return { text };
	}

	/** A help plan for one student from their own records; the AI never sees the student's name. */
	static async supportPlan(user: AuthUser | null, studentId: string) {
		requireUser(user);
		const student = await prisma.student.findUnique({
			where: { id: studentId },
			select: { id: true, classroom: { select: { grade: true } } }
		});
		if (!student) {
			throw new HttpError(404, 'ไม่พบนักเรียน');
		}
		const today = toDbDate(bangkokTodayKey());
		const since = new Date(today.getTime() - 90 * DAY_MS);
		const [attendance, gateLate, behavior, leaves] = await Promise.all([
			prisma.attendance.groupBy({
				by: ['status'],
				where: { studentId, session: { date: { gte: since, lte: today }, period: { gt: 0 } } },
				_count: { _all: true }
			}),
			prisma.gateCheckIn.count({ where: { studentId, status: 'LATE', date: { gte: since } } }),
			prisma.behaviorRecord.findMany({ where: { studentId, date: { gte: since } }, select: { points: true, category: true }, take: 50 }),
			prisma.leaveRequest.findMany({ where: { studentId, startDate: { gte: since } }, select: { type: true, status: true }, take: 50 })
		]);
		const facts = {
			grade: `ม.${student.classroom.grade}`,
			periodsLast90Days: Object.fromEntries(attendance.map((row) => [row.status, row._count._all])),
			lateAtGate: gateLate,
			behaviorRecords: behavior,
			leaveRequests: leaves
		};
		const text = await askClaude({
			system: 'คุณช่วยครูที่ปรึกษาตามระบบดูแลช่วยเหลือนักเรียน (รู้จักนักเรียนรายบุคคล คัดกรอง ส่งเสริม ป้องกันและแก้ไข ส่งต่อ)',
			prompt: `ข้อมูลนักเรียน 1 คนในช่วง 90 วัน (JSON):\n${JSON.stringify(facts)}\n\nสรุปสัญญาณที่น่าห่วงจากข้อมูล 2-3 บรรทัด แล้วเสนอแผนช่วยเหลือ 4-6 ข้อ แต่ละข้อบอกว่าใครทำ (ครูที่ปรึกษา ครูแนะแนว ครูประจำวิชา ผู้ปกครอง ฝ่ายวิชาการ) และควรทำภายในเมื่อไร ถ้าข้อมูลไม่มีสัญญาณน่าห่วงให้บอกตรงๆ`,
			effort: 'medium'
		});
		return { text };
	}

	static async readMedicalCertificate(user: AuthUser | null, file: File) {
		requireSignedIn(user);
		const image = await readImage(file);
		const result = await askClaudeJson<{
			patientName: string | null;
			visitDate: string | null;
			diagnosis: string | null;
			restFrom: string | null;
			restTo: string | null;
			restDays: number | null;
			unreadable: string[];
		}>({
			system: 'คุณอ่านใบรับรองแพทย์ภาษาไทยจากรูปถ่าย ห้ามเดาส่วนที่อ่านไม่ออก',
			prompt: `อ่านใบรับรองแพทย์ในรูป ตอบ JSON: {"patientName": string|null, "visitDate": "YYYY-MM-DD" (ค.ศ.)|null, "diagnosis": string|null, "restFrom": "YYYY-MM-DD"|null, "restTo": "YYYY-MM-DD"|null, "restDays": number|null, "unreadable": [ชื่อช่องที่อ่านไม่ออก]} ถ้าวันที่เป็น พ.ศ. ให้แปลงเป็น ค.ศ. ถ้ารูปไม่ใช่ใบรับรองแพทย์ ให้ทุกช่องเป็น null และ unreadable = ["ไม่ใช่ใบรับรองแพทย์"]`,
			images: [image],
			effort: 'low'
		});
		if (!result.data) {
			throw new HttpError(502, 'อ่านใบรับรองแพทย์ไม่สำเร็จ ลองถ่ายรูปให้ชัดขึ้น');
		}
		return result.data;
	}

	static async readReceipt(user: AuthUser | null, file: File) {
		const admin = requireAdmin(user);
		const image = await readImage(file);
		const { projects } = await BudgetService.list(admin);
		const result = await askClaudeJson<{
			vendor: string | null;
			date: string | null;
			items: { name: string; amount: number }[];
			total: number | null;
			description: string | null;
			suggestedProjectId: string | null;
			reason: string | null;
		}>({
			system: 'คุณอ่านใบเสร็จและใบส่งของภาษาไทยจากรูปถ่าย ห้ามเดาตัวเลขที่อ่านไม่ออก',
			prompt: `อ่านใบเสร็จในรูป ตอบ JSON: {"vendor": string|null, "date": "YYYY-MM-DD" (ค.ศ.)|null, "items": [{"name": string, "amount": number}], "total": number|null, "description": "สรุปรายการสั้นๆ ไม่เกิน 80 ตัวอักษร"|null, "suggestedProjectId": id ของโครงการที่น่าจะใช้งบนี้|null, "reason": เหตุผลที่เลือกโครงการ|null}\n\nโครงการปีนี้: ${JSON.stringify(projects.map((project) => ({ id: project.id, name: project.name, remaining: project.remaining })))}`,
			images: [image],
			effort: 'low'
		});
		if (!result.data) {
			throw new HttpError(502, 'อ่านใบเสร็จไม่สำเร็จ ลองถ่ายรูปให้ชัดขึ้น');
		}
		const data = result.data;
		if (data.suggestedProjectId && !projects.some((project) => project.id === data.suggestedProjectId)) {
			data.suggestedProjectId = null;
		}
		return data;
	}
}
