import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { prisma, toDbDate } from '../../shared/db';
import { HttpError } from '../../shared/errors';
import { requireManage, requireUser, type AuthUser } from '../../shared/auth';
import { writeAuditLog, type AuditActor } from '../../shared/audit';
import { formatPeriodLabel, formatThaiDate } from '../../shared/format';
import { ReportService } from '../reports/service';
import type { AttendanceStatus } from '../../generated/prisma/client';
import type { LineWebhookEvent } from './model';

// ---------- settings (read on each use, so tests and a redeploy with new variables just work) ----------

const config = () => ({
	channelSecret: process.env.LINE_CHANNEL_SECRET?.trim() ?? '',
	accessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN?.trim() ?? '',
	/** This site's public https address: LINE fetches the report pictures from it (without it the counts card goes instead). */
	appUrl: process.env.APP_URL?.trim().replace(/\/+$/, '') ?? '',
	/** "16:30": push each bound group its day summary at this Bangkok time, Monday–Friday. Off when unset. */
	dailyPushAt: process.env.LINE_DAILY_PUSH_AT?.trim() ?? ''
});

// ---------- talking to LINE ----------

type LineMessage = Record<string, unknown>;

/** One Messaging API call. A failure is logged, never thrown: LINE must still get its 200 for the webhook. */
async function callLine(path: string, body?: unknown) {
	const response = await fetch(`https://api.line.me/v2/bot${path}`, {
		method: body === undefined ? 'GET' : 'POST',
		headers: { authorization: `Bearer ${config().accessToken}`, 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	}).catch((error) => {
		console.error(`[LINE ${path}]`, error);
		return null;
	});
	if (response && !response.ok) {
		console.error(`[LINE ${path}] ${response.status}`, await response.text());
		return null;
	}
	return response;
}

/** Reply to what someone just sent: free, but the reply token works once and only for a short time. */
const reply = (replyToken: string, messages: LineMessage[]) => callLine('/message/reply', { replyToken, messages });
/** Message a group on our own: counts toward the LINE OA's monthly quota, once per member of the group. */
const push = (to: string, messages: LineMessage[]) => callLine('/message/push', { to, messages });
const text = (message: string): LineMessage => ({ type: 'text', text: message });

async function getGroupName(groupId: string) {
	const response = await callLine(`/group/${groupId}/summary`);
	return response ? (((await response.json()) as { groupName?: string }).groupName ?? null) : null;
}

/** The bot's own LINE ID ("@123abcd") and name, for the "add as a friend" link on the web; looked up once. */
let botInfo: { basicId: string; displayName: string } | null = null;
async function getBotInfo() {
	if (!botInfo) {
		const response = await callLine('/info');
		botInfo = response ? ((await response.json()) as { basicId: string; displayName: string }) : null;
	}
	return botInfo;
}

function isSignatureValid(rawBody: string, signature: string | null) {
	const { channelSecret } = config();
	if (!channelSecret || !signature) {
		return false;
	}
	const expected = createHmac('sha256', channelSecret).update(rawBody).digest();
	const received = Buffer.from(signature, 'base64');
	return received.length === expected.length && timingSafeEqual(received, expected);
}

// ---------- bind codes ----------
// The web shows a code; typing it in a LINE group binds that group to the room. One use, 10 minutes.
// shortcut: kept in memory, so a restart drops unused codes (the teacher makes a new one); move to the database if
// the API ever runs on more than one instance.

const BIND_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
const BIND_CODE_LENGTH = 6;
const BIND_CODE_LIFETIME_MS = 10 * 60_000;
// an expired code is still recognised for a day, so the bot can say it expired instead of staying quiet
const EXPIRED_CODE_MEMORY_MS = 24 * 60 * 60_000;
const bindCodes = new Map<string, { classroomId: string; actor: AuditActor; expiresAt: number }>();

/** A group message that is a bind code: the binding it carries, or 'expired'. null = not a code (or one already used). */
function takeBindCode(message: string) {
	const code = message.trim().toUpperCase();
	const entry = bindCodes.get(code);
	if (!entry) {
		return null;
	}
	bindCodes.delete(code);
	return entry.expiresAt > Date.now() ? entry : 'expired';
}

// ---------- the day summary card ----------

const STATUS_LABELS: [AttendanceStatus, string][] = [
	['PRESENT', 'มา'],
	['LATE', 'สาย'],
	['ABSENT', 'ขาด'],
	['LEAVE', 'ลา']
];

/** Today in Thailand as YYYY-MM-DD (the server runs in UTC). */
export const bangkokDateKey = (now = new Date()) => now.toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });

/** A room's checks on a day, counted per period; null when the room does not exist. */
async function loadDay(classroomId: string, dateKey: string) {
	const classroom = await prisma.classroom.findUnique({ where: { id: classroomId }, select: { id: true, name: true } });
	if (!classroom) {
		return null;
	}
	const date = toDbDate(dateKey);
	const sessions = await prisma.attendanceSession.findMany({
		where: { classroomId, date },
		select: { period: true, records: { select: { status: true } } },
		orderBy: { period: 'asc' }
	});
	const rows = sessions.map((session) => {
		const counts = STATUS_LABELS.map(([status, label]) => `${label} ${session.records.filter((record) => record.status === status).length}`).join(' · ');
		return { period: formatPeriodLabel(session.period), counts };
	});
	return { classroom, dateKey, title: `สรุปการมาเรียน ${classroom.name}`, dateLabel: formatThaiDate(date), rows };
}

type Day = NonNullable<Awaited<ReturnType<typeof loadDay>>>;

const countsText = (day: Day) => `${day.title} ${day.dateLabel}\n${day.rows.map((row) => `${row.period}: ${row.counts}`).join('\n')}`;

/** The counts as a Flex card: what a group gets when the report pictures cannot be made. */
function toCard(day: Day): LineMessage {
	const reportUrl = config().appUrl ? `${config().appUrl}/report/room/${day.classroom.id}?date=${day.dateKey}` : '';
	return {
		type: 'flex',
		altText: `${day.title} ${day.dateLabel} — ${day.rows.map((row) => `${row.period}: ${row.counts}`).join(' / ')}`,
		contents: {
			type: 'bubble',
			header: {
				type: 'box',
				layout: 'vertical',
				contents: [
					{ type: 'text', text: day.title, weight: 'bold', size: 'lg', wrap: true },
					{ type: 'text', text: day.dateLabel, size: 'sm', color: '#777777' }
				]
			},
			body: {
				type: 'box',
				layout: 'vertical',
				spacing: 'sm',
				contents: day.rows.map((row) => ({
					type: 'box',
					layout: 'horizontal',
					spacing: 'md',
					contents: [
						{ type: 'text', text: row.period, size: 'sm', color: '#555555', flex: 2 },
						{ type: 'text', text: row.counts, size: 'sm', color: '#111111', flex: 5, wrap: true }
					]
				}))
			},
			...(reportUrl && {
				footer: {
					type: 'box',
					layout: 'vertical',
					contents: [{ type: 'button', style: 'primary', color: '#C2185B', action: { type: 'uri', label: 'ดูรายงานของห้อง', uri: reportUrl } }]
				}
			})
		}
	};
}

// LINE takes at most 5 messages per send (and counts them as one): the counts line plus up to 4 pages.
const MAX_REPORT_PAGES = 4;

/**
 * What a group gets for a room and day: a line of counts, then the daily letter (with the students' names) as
 * pictures. LINE bots cannot send files, so the PDF goes as images that LINE fetches from APP_URL; without an https
 * APP_URL, or when the PDF cannot be made, the counts card goes instead.
 * null when there is nothing to send: no such room, or no check that day and `includeEmpty` is off (the daily push).
 */
async function buildDayMessages(classroomId: string, dateKey: string, { includeEmpty }: { includeEmpty: boolean }): Promise<LineMessage[] | null> {
	const day = await loadDay(classroomId, dateKey);
	if (!day || (!day.rows.length && !includeEmpty)) {
		return null;
	}
	if (!day.rows.length) {
		return [text(`${day.title} ${day.dateLabel}\nวันนี้ยังไม่ได้เช็คชื่อ`)];
	}
	const { appUrl } = config();
	if (appUrl.startsWith('https://')) {
		const version = Date.now().toString(36);
		const imageUrl = (page: number, preview: boolean) =>
			`${appUrl}/api/public/classrooms/${classroomId}/report-image?date=${dateKey}&v=${version}&page=${page}${preview ? '&preview=1' : ''}`;
		try {
			const pages = await ReportService.getClassroomReportImages(classroomId, dateKey, version);
			const images = pages.slice(0, MAX_REPORT_PAGES).map((_, index) => ({
				type: 'image',
				originalContentUrl: imageUrl(index + 1, false),
				previewImageUrl: imageUrl(index + 1, true)
			}));
			return [text(countsText(day)), ...images];
		} catch (error) {
			console.error('[LINE report pictures]', error);
		}
	}
	return [toCard(day)];
}

// ---------- what the bot says ----------

const SUMMARY_COMMANDS = ['สรุป', 'สรุปวันนี้'];
const HELP_COMMANDS = ['วิธีใช้', 'help'];
const WELCOME_TEXT =
	'สวัสดีครับ บอทนี้ส่งสรุปการมาเรียนของห้องในกลุ่มนี้\n\nเริ่มใช้: ครูที่ปรึกษาหรือผู้ดูแลเปิดเว็บ → ห้องเรียน → กลุ่ม LINE → สร้างรหัส แล้วพิมพ์รหัสนั้นในกลุ่มนี้';
const HELP_TEXT = 'พิมพ์ "สรุป" เพื่อดูการมาเรียนของห้องวันนี้';
const DIRECT_CHAT_TEXT = 'บอทนี้ใช้ในกลุ่ม LINE ของห้องเรียน — เชิญบอทเข้ากลุ่ม แล้วผูกกลุ่มกับห้องจากหน้าเว็บ';

async function handleGroupText(groupId: string, replyToken: string, message: string) {
	const command = message.trim().toLowerCase();
	const bindEntry = takeBindCode(message);
	if (bindEntry === 'expired') {
		await reply(replyToken, [text('รหัสนี้หมดอายุแล้ว (ใช้ได้ 10 นาที) — สร้างรหัสใหม่จากหน้าเว็บ แล้วพิมพ์ในกลุ่มนี้อีกครั้ง')]);
		return;
	}
	if (bindEntry) {
		const [classroom, name] = await Promise.all([
			prisma.classroom.findUnique({ where: { id: bindEntry.classroomId }, select: { name: true } }),
			getGroupName(groupId)
		]);
		if (!classroom) {
			return;
		}
		await prisma.$transaction(async (transaction) => {
			await transaction.lineGroup.upsert({
				where: { groupId },
				create: { groupId, name, classroomId: bindEntry.classroomId, boundAt: new Date() },
				update: { name, classroomId: bindEntry.classroomId, boundAt: new Date() }
			});
			await writeAuditLog(
				bindEntry.actor,
				{
					action: 'classroom.update',
					summary: `ผูกกลุ่ม LINE ${name ? `"${name}" ` : ''}กับห้อง ${classroom.name}`,
					classroomId: bindEntry.classroomId,
					details: { lineGroupId: groupId }
				},
				transaction
			);
		});
		await reply(replyToken, [text(`ผูกกลุ่มนี้กับห้อง ${classroom.name} แล้ว ✅\n${HELP_TEXT}`)]);
		return;
	}
	if (SUMMARY_COMMANDS.includes(command)) {
		const group = await prisma.lineGroup.findUnique({ where: { groupId }, select: { classroomId: true } });
		const messages = group?.classroomId ? await buildDayMessages(group.classroomId, bangkokDateKey(), { includeEmpty: true }) : null;
		await reply(replyToken, messages ?? [text('กลุ่มนี้ยังไม่ได้ผูกกับห้องเรียน — ให้ครูที่ปรึกษาสร้างรหัสจากหน้าเว็บแล้วพิมพ์ในกลุ่มนี้')]);
		return;
	}
	if (HELP_COMMANDS.includes(command)) {
		await reply(replyToken, [text(HELP_TEXT)]);
	}
	// anything else is the group's own conversation: the bot stays quiet and keeps nothing
}

async function handleEvent(event: LineWebhookEvent) {
	const groupId = event.source?.type === 'group' ? event.source.groupId : undefined;
	if (event.type === 'join' && groupId) {
		await prisma.lineGroup.upsert({ where: { groupId }, create: { groupId }, update: {} });
		if (event.replyToken) {
			await reply(event.replyToken, [text(WELCOME_TEXT)]);
		}
		return;
	}
	if (event.type === 'leave' && groupId) {
		await prisma.lineGroup.deleteMany({ where: { groupId } });
		return;
	}
	if (event.type !== 'message' || event.message?.type !== 'text' || !event.replyToken) {
		return;
	}
	if (groupId) {
		await handleGroupText(groupId, event.replyToken, event.message.text ?? '');
	} else if (event.source?.type === 'user') {
		await reply(event.replyToken, [text(DIRECT_CHAT_TEXT)]);
	}
}

// ---------- the service ----------

export abstract class LineService {
	static isEnabled() {
		const { channelSecret, accessToken } = config();
		return Boolean(channelSecret && accessToken);
	}

	/** For the web: whether the bot is set up, and its LINE ID for the "add as a friend" link. */
	static async getStatus(user: AuthUser | null) {
		requireUser(user);
		if (!LineService.isEnabled()) {
			return { enabled: false, bot: null };
		}
		return { enabled: true, bot: await getBotInfo() };
	}

	/** LINE's webhook. Anything without a valid signature is refused; after that LINE always gets a 200. */
	static async handleWebhook(rawBody: string, signature: string | null) {
		if (!LineService.isEnabled()) {
			throw new HttpError(503, 'ยังไม่ได้ตั้งค่า LINE');
		}
		if (!isSignatureValid(rawBody, signature)) {
			throw new HttpError(401, 'ลายเซ็นไม่ถูกต้อง');
		}
		const { events = [] } = JSON.parse(rawBody) as { events?: LineWebhookEvent[] };
		for (const event of events) {
			await handleEvent(event).catch((error) => console.error('[LINE webhook]', error));
		}
		return { ok: true };
	}

	static async createBindCode(user: AuthUser | null, classroomId: string) {
		const actor = await requireManage(user, classroomId);
		if (!LineService.isEnabled()) {
			throw new HttpError(503, 'ยังไม่ได้ตั้งค่า LINE — ติดต่อผู้ดูแลระบบ');
		}
		await prisma.classroom.findUniqueOrThrow({ where: { id: classroomId }, select: { id: true } });
		const now = Date.now();
		for (const [code, entry] of bindCodes) {
			if (entry.expiresAt + EXPIRED_CODE_MEMORY_MS <= now) {
				bindCodes.delete(code);
			}
		}
		let code = '';
		do {
			code = Array.from({ length: BIND_CODE_LENGTH }, () => BIND_CODE_ALPHABET[randomInt(BIND_CODE_ALPHABET.length)]).join('');
		} while (bindCodes.has(code));
		const expiresAt = now + BIND_CODE_LIFETIME_MS;
		bindCodes.set(code, { classroomId, actor: { id: actor.id, role: actor.role, name: actor.name }, expiresAt });
		return { code, expiresAt: new Date(expiresAt).toISOString() };
	}

	static async listGroups(user: AuthUser | null, classroomId: string) {
		await requireManage(user, classroomId);
		const groups = await prisma.lineGroup.findMany({ where: { classroomId }, orderBy: { boundAt: 'asc' } });
		return groups.map((group) => ({ groupId: group.groupId, name: group.name, boundAt: group.boundAt?.toISOString() ?? null }));
	}

	/** The bot stays in the group but no longer answers for the room; binding again needs a new code. */
	static async unbindGroup(user: AuthUser | null, groupId: string) {
		requireUser(user);
		const group = await prisma.lineGroup.findUniqueOrThrow({ where: { groupId }, include: { classroom: { select: { name: true } } } });
		if (!group.classroomId) {
			return { ok: true };
		}
		const actor = await requireManage(user, group.classroomId);
		await prisma.$transaction(async (transaction) => {
			await transaction.lineGroup.update({ where: { groupId }, data: { classroomId: null, boundAt: null } });
			await writeAuditLog(
				actor,
				{
					action: 'classroom.update',
					summary: `ยกเลิกการผูกกลุ่ม LINE ${group.name ? `"${group.name}" ` : ''}กับห้อง ${group.classroom?.name ?? '?'}`,
					classroomId: group.classroomId,
					details: { lineGroupId: groupId }
				},
				transaction
			);
		});
		return { ok: true };
	}

	/** What a group gets for a room and day (also used by tests). */
	static buildDayMessages = buildDayMessages;

	/** Push each bound group its room's day summary; rooms with no check that day are skipped (saves quota). */
	static async pushDailySummaries(dateKey = bangkokDateKey()) {
		const groups = await prisma.lineGroup.findMany({ where: { classroomId: { not: null } }, select: { groupId: true, classroomId: true } });
		let sent = 0;
		for (const group of groups) {
			const messages = await buildDayMessages(group.classroomId!, dateKey, { includeEmpty: false });
			if (messages && (await push(group.groupId, messages))) {
				sent++;
			}
		}
		return { sent };
	}

	/** Best-effort text notification to every LINE group bound to `classroomId`. Silent no-op when LINE isn't configured. */
	static async notifyClassroomGroups(classroomId: string, messageText: string) {
		if (!LineService.isEnabled()) {
			return { sent: 0 };
		}
		const groups = await prisma.lineGroup.findMany({ where: { classroomId }, select: { groupId: true } });
		if (groups.length === 0) {
			return { sent: 0 };
		}
		let sent = 0;
		for (const group of groups) {
			if (await push(group.groupId, [text(messageText)])) {
				sent++;
			}
		}
		return { sent };
	}

	/** Start the daily push when LINE_DAILY_PUSH_AT is set (checked twice a minute, Monday–Friday, once a day). */
	static startDailyPush() {
		const { dailyPushAt } = config();
		if (!LineService.isEnabled() || !/^\d{2}:\d{2}$/.test(dailyPushAt)) {
			return;
		}
		let lastPushedDate = '';
		setInterval(() => {
			const now = new Date();
			const time = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });
			const weekday = now.toLocaleDateString('en-US', { timeZone: 'Asia/Bangkok', weekday: 'short' });
			const today = bangkokDateKey(now);
			if (time !== dailyPushAt || weekday === 'Sat' || weekday === 'Sun' || lastPushedDate === today) {
				return;
			}
			lastPushedDate = today;
			LineService.pushDailySummaries(today)
				.then(({ sent }) => console.log(`[LINE] daily summary pushed to ${sent} group(s)`))
				.catch((error) => console.error('[LINE daily push]', error));
		}, 30_000);
		console.log(`[LINE] daily summary push on at ${dailyPushAt} (Bangkok), Monday–Friday`);
	}
}
