<script module lang="ts">
	import type { ClassroomReport } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';

	// Hovering along a row would ask for the same room-day again and again; reuse it for a minute.
	const reportCache = new Map<string, { loadedAt: number; report: Promise<ClassroomReport> }>();
	function loadReport(classroomId: string, date: string) {
		const key = `${classroomId}|${date}`;
		const cached = reportCache.get(key);
		if (cached && Date.now() - cached.loadedAt < 60_000) {
			return cached.report;
		}
		const report = apiClient.request<ClassroomReport>(`/public/classrooms/${classroomId}?date=${date}`);
		reportCache.set(key, { loadedAt: Date.now(), report });
		report.catch(() => reportCache.delete(key));
		return report;
	}
</script>

<script lang="ts">
	// Hover card for one cell of the status board: subject, who checked it, and who was not in class.
	import type { Period, Status } from '#lib/types.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { STATUS, formatPeriodLabel, formatSessionSubject, getFullName, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { CircleAlert, Clock, LoaderCircle } from '@lucide/svelte';

	let {
		classroomId,
		classroomName,
		grade,
		date,
		periods,
		isOverdue
	}: { classroomId: string; classroomName: string; grade: number; date: string; periods: Period[]; isOverdue: boolean } = $props();

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const NAMES_SHOWN = 5;

	let report = $state<ClassroomReport | null>(null);
	let errorMessage = $state('');

	$effect(() => {
		let isCurrent = true;
		loadReport(classroomId, date)
			.then((result) => {
				if (isCurrent) {
					report = result;
				}
			})
			.catch((error: Error) => {
				if (isCurrent) {
					errorMessage = error.message;
				}
			});
		return () => {
			isCurrent = false;
		};
	});

	const first = $derived(periods[0]!);
	const last = $derived(periods[periods.length - 1]!);
	const heading = $derived(periods.length > 1 ? `คาบ ${first.number}–${last.number}` : formatPeriodLabel(first.number));
	// A merged cell is one subject and teacher across its periods; its marks come from the first period.
	const session = $derived(report?.sessions.find((item) => item.period === first.number));
	const subject = $derived(session && !isHomeroomPeriod(first.number) ? academicStore.findSubjectByCode(grade, session.subjectCode) : undefined);
	const statusOf = (studentId: string): Status => session?.records[studentId] ?? 'present';
	const notPresent = $derived(report && session ? report.students.filter((student) => statusOf(student.id) !== 'present') : []);
</script>

<p class="flex items-baseline justify-between gap-3">
	<span class="text-lead font-semibold">ห้อง {classroomName} · {heading}</span>
	<span class="mono shrink-0 text-caption text-ink-faint">{first.start}–{last.end}</span>
</p>

{#if errorMessage}
	<p class="mt-2 text-small text-absent-ink">{errorMessage}</p>
{:else if !report}
	<p class="mt-2 flex items-center gap-2 text-small text-ink-faint"><LoaderCircle size={14} class="animate-spin" />กำลังโหลด...</p>
{:else if session}
	<p class="mt-1 text-small text-ink-soft">
		<span class={isHomeroomPeriod(first.number) ? '' : 'mono font-medium text-ink'}>{formatSessionSubject(first.number, session.subjectCode)}</span
		>{#if subject}&nbsp;{subject.name}{/if}
		· เช็คโดย {session.recordedBy ? `ครู ${session.recordedBy}` : '—'}
	</p>
	<ul class="mt-3 grid grid-cols-4 gap-1.5">
		{#each STATUS_ORDER as status}
			{@const count = report.students.filter((student) => statusOf(student.id) === status).length}
			<li class="rounded-lg border border-line py-1 text-center">
				<span class="flex items-center justify-center gap-1 text-caption text-ink-faint"
					><span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].shortLabel}</span
				>
				<span class="figure block text-lead {count ? '' : 'text-ink-faint'}">{count}</span>
			</li>
		{/each}
	</ul>
	{#if notPresent.length}
		<ul class="mt-3 space-y-1 text-small">
			{#each notPresent.slice(0, NAMES_SHOWN) as student (student.id)}
				<li class="flex justify-between gap-3">
					<span class="truncate text-ink">{student.number}. {getFullName(student)}</span>
					<span class="shrink-0 text-ink-faint">{STATUS[statusOf(student.id)].label}</span>
				</li>
			{/each}
		</ul>
		{#if notPresent.length > NAMES_SHOWN}
			<p class="mt-1 text-caption text-ink-faint">และอีก {notPresent.length - NAMES_SHOWN} คน — กดชื่อห้องเพื่อดูทั้งหมด</p>
		{/if}
	{:else}
		<p class="mt-3 text-small text-present-ink">มาเรียนครบทุกคน</p>
	{/if}
{:else if isOverdue}
	<p class="mt-2 flex items-center gap-1.5 text-small text-late-ink"><CircleAlert size={14} class="shrink-0" />เลยเวลาแล้ว แต่ยังไม่มีการเช็คชื่อ</p>
{:else}
	<p class="mt-2 flex items-center gap-1.5 text-small text-ink-faint"><Clock size={14} class="shrink-0" />ยังไม่ได้เช็คชื่อคาบนี้</p>
{/if}
