<script lang="ts">
	// Public: one classroom's attendance for a chosen day — every student x every period.
	import type { AttendanceSession, ClassroomReport } from '#lib/types.js';
	import { ApiError, apiClient } from '#lib/stores/api.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { STATUS, STATUS_CELL_CLASS, formatPeriodLabel, getFullName, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { TODAY_KEY, addDaysToDateKey, formatThaiDate, fromDateKey } from '#lib/utils/date.js';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import SessionPhotoModal from '#lib/components/report/SessionPhotoModal.svelte';
	import { Camera, ChevronLeft, ChevronRight, FileDown, LoaderCircle, MapPin, Maximize2, Users } from '@lucide/svelte';

	let {
		classroomId,
		initialDate = TODAY_KEY,
		embedded = false
	}: {
		classroomId: string;
		initialDate?: string;
		embedded?: boolean;
	} = $props();

	const resolveInitialDate = () => {
		if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) && initialDate <= TODAY_KEY) {
			return initialDate;
		}
		return TODAY_KEY;
	};

	let selectedDate = $state(resolveInitialDate());
	let report = $state<ClassroomReport | null>(null);
	let staffPhotoSessions = $state<AttendanceSession[]>([]);
	let viewingPhoto = $state<{ sessionId: string; title: string; subtitle: string } | null>(null);
	let isPhotoModalOpen = $state(false);
	let isLoading = $state(true);
	let errorMessage = $state('');

	$effect(() => {
		const targetClassroomId = classroomId;
		const date = selectedDate;
		const isStaff = Boolean(authStore.user);
		let isCurrent = true;
		isLoading = true;
		errorMessage = '';
		apiClient
			.request<ClassroomReport>(`/public/classrooms/${targetClassroomId}?date=${date}`)
			.then((result) => {
				if (isCurrent) {
					report = result;
				}
			})
			.catch((error: Error) => {
				if (isCurrent) {
					errorMessage = error instanceof ApiError && error.status === 404 ? 'ไม่พบห้องเรียนนี้' : error.message;
				}
			})
			.finally(() => {
				if (isCurrent) {
					isLoading = false;
				}
			});
		if (isStaff) {
			attendanceStore
				.listForClassroomDate(targetClassroomId, date)
				.then((sessions) => {
					if (isCurrent) {
						staffPhotoSessions = sessions.filter((session) => session.hasPhoto);
					}
				})
				.catch(() => {
					if (isCurrent) {
						staffPhotoSessions = [];
					}
				});
		} else {
			staffPhotoSessions = [];
		}
		return () => {
			isCurrent = false;
		};
	});

	function openPhotoModal(session: AttendanceSession) {
		viewingPhoto = {
			sessionId: session.id,
			title: `รูปประกอบการเช็คชื่อ · ห้อง ${report?.classroom.name ?? ''} ${formatPeriodLabel(session.period)}`,
			subtitle: `${formatThaiDate(fromDateKey(selectedDate))} · โดย ${session.recordedBy ?? '—'}`
		};
		isPhotoModalOpen = true;
	}

	// The server renders each PDF; the browser's own viewer opens it in a new tab. The summary covers the chosen day's month so far.
	const pdfLinks = $derived([
		{ label: 'หนังสือรายงาน', href: `/api/public/classrooms/${classroomId}/pdf?date=${selectedDate}` },
		{ label: 'แบบสำรวจ', href: `/api/public/classrooms/${classroomId}/survey?date=${selectedDate}` },
		{ label: 'สรุปทั้งเดือน', href: `/api/public/classrooms/${classroomId}/summary?from=${selectedDate.slice(0, 8)}01&to=${selectedDate}` }
	]);

	const sessionByPeriod = $derived(new Map((report?.sessions ?? []).map((session) => [session.period, session])));
	const countPresent = (period: number) => {
		const records = sessionByPeriod.get(period)?.records;
		if (!records) {
			return null;
		}
		return Object.values(records).filter((status) => status === 'present' || status === 'late').length;
	};
</script>

<svelte:head>
	{#if !embedded}
		<title>{report ? `ห้อง ${report.classroom.name}` : 'รายงานห้องเรียน'} · รายงานการเช็คชื่อ</title>
	{/if}
</svelte:head>

{#if errorMessage && !report}
	<div class="card p-10 text-center text-[15px] text-ink-faint">{errorMessage}</div>
{:else if !report}
	<PageSkeleton variant="table" />
{:else}
	{@const classroom = report.classroom}
	<div class="reveal">
		<section class="mb-5 flex flex-wrap items-end justify-between gap-4">
			<div>
				{#if embedded}
					<h3 class="text-[20px] leading-tight font-semibold">รายชื่อนักเรียนห้อง {classroom.name} รายคาบ</h3>
				{:else}
					<h1 class="text-[30px] leading-tight font-semibold">รายงานห้อง {classroom.name}</h1>
				{/if}
				<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-ink-faint">
					<span class="flex items-center gap-1"><MapPin size={14} />{classroom.room}</span>
					<span class="flex items-center gap-1"><Users size={14} />{report.students.length} คน</span>
					<span>เช็คแล้ว {report.sessions.length}/{academicStore.periods.length} คาบ</span>
				</p>
			</div>
			<!-- Day picker -->
			<div class="flex items-center gap-1.5">
				<button
					class="btn-ghost w-11 px-0"
					aria-label="วันก่อนหน้า"
					onclick={() => (selectedDate = addDaysToDateKey(selectedDate, -1))}><ChevronLeft size={18} /></button
				>
				<DatePicker bind:value={selectedDate} label="เลือกวันที่" />
				<button
					class="btn-ghost w-11 px-0"
					aria-label="วันถัดไป"
					disabled={selectedDate >= TODAY_KEY}
					onclick={() => (selectedDate = addDaysToDateKey(selectedDate, 1))}><ChevronRight size={18} /></button
				>
				{#if selectedDate !== TODAY_KEY}
					<button class="btn-ghost px-3.5 text-[14px]" onclick={() => (selectedDate = TODAY_KEY)}>วันนี้</button>
				{/if}
			</div>
		</section>

		<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
			<p class="flex items-center gap-2 text-[16px] font-medium text-ink-soft">
				{formatThaiDate(fromDateKey(selectedDate))}
				{#if isLoading}<LoaderCircle size={15} class="animate-spin text-ink-faint" />{/if}
			</p>
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="ดาวน์โหลด PDF">
				{#each pdfLinks as link (link.label)}
					<a href={link.href} target="_blank" rel="noopener" class="btn-ghost px-3 text-[14px]"><FileDown size={15} />{link.label}</a>
				{/each}
			</div>
			<p class="w-full text-[13px] text-ink-faint md:hidden">เลื่อนตารางซ้าย–ขวาเพื่อดูครบ {academicStore.periods.length} คาบ</p>
		</div>

		<section class="card overflow-hidden">
			<div class="overflow-x-auto">
				<table class="w-full min-w-[760px]">
					<thead>
						<tr>
							<th class="th w-1 align-top whitespace-nowrap">เลขที่</th>
							<th class="th sticky left-0 z-[1] bg-page align-top whitespace-nowrap shadow-[1px_0_0_var(--color-line)] md:static md:bg-page/70 md:shadow-none">ชื่อ - สกุล</th>
							{#each academicStore.periods as period}
								{@const session = sessionByPeriod.get(period.number)}
								<th class="th text-center align-top whitespace-nowrap">
									<span class="block text-ink-soft">{formatPeriodLabel(period.number)}</span>
									{#if session}
										<span
											class="{isHomeroomPeriod(period.number) ? '' : 'mono'} block font-normal text-ink-soft"
											title="เช็คโดย {session.recordedBy ?? '—'}"
										>
											{isHomeroomPeriod(period.number) ? 'เช็คแล้ว' : session.subjectCode}
										</span>
									{:else}
										<span class="block font-normal text-ink-faint">ยังไม่เช็ค</span>
									{/if}
								</th>
							{/each}
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each report.students as student (student.id)}
							<tr class="group hover:bg-page/70">
								<td class="td mono text-ink-faint">{student.number}</td>
								<td class="td sticky left-0 z-[1] bg-white whitespace-nowrap shadow-[1px_0_0_var(--color-line)] group-hover:bg-page md:static md:bg-transparent md:shadow-none md:group-hover:bg-transparent">
									<a href="/report/student/{student.id}" class="font-medium text-ink hover:text-brand-700 hover:underline">{getFullName(student)}</a>
								</td>
								{#each academicStore.periods as period}
									{@const status = sessionByPeriod.get(period.number)?.records[student.id]}
									<td class="px-1 py-1.5 text-center">
										{#if status}
											<span class="inline-flex h-9 min-w-11 items-center justify-center rounded-md px-2 text-[14px] font-medium {STATUS_CELL_CLASS[status]}"
												>{STATUS[status].shortLabel}</span
											>
										{:else}
											<span class="text-[14px] text-ink-faint">–</span>
										{/if}
									</td>
								{/each}
							</tr>
						{:else}
							<tr><td colspan={academicStore.periods.length + 2} class="px-5 py-12 text-center text-[15px] text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</td></tr>
						{/each}
					</tbody>
					{#if report.students.length}
						<tfoot>
							<tr class="border-t border-line-strong bg-page/60">
								<td></td>
								<td class="td sticky left-0 z-[1] bg-page text-[14px] font-medium whitespace-nowrap text-ink-soft shadow-[1px_0_0_var(--color-line)] md:static md:bg-transparent md:shadow-none">มาเรียน (รวมมาสาย)</td>
								{#each academicStore.periods as period}
									{@const presentCount = countPresent(period.number)}
									<td class="td text-center text-[14px] text-ink-soft">{presentCount === null ? '–' : `${presentCount}/${report.students.length}`}</td>
								{/each}
							</tr>
						</tfoot>
					{/if}
				</table>
			</div>
		</section>
		{#if report.sessions.length}
			<p class="mt-2 text-[14px] text-ink-faint">
				ผู้เช็คชื่อ: {report.sessions.map((session) => `${formatPeriodLabel(session.period)} ${session.recordedBy ?? '—'}`).join(' · ')}
			</p>
		{/if}
		{#if authStore.user && staffPhotoSessions.length}
			<div class="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-page/50 px-4 py-3">
				<span class="flex items-center gap-1.5 text-[14px] font-medium text-ink-soft">
					<Camera size={15} class="text-brand-700" />รูปประกอบการเช็คชื่อ:
				</span>
				{#each staffPhotoSessions as session (session.id)}
					<button
						type="button"
						class="chip cursor-pointer bg-white hover:border-ink/40 hover:bg-page"
						onclick={() => openPhotoModal(session)}
					>
						<Camera size={13} class="shrink-0 text-brand-700" />
						{formatPeriodLabel(session.period)}{#if !isHomeroomPeriod(session.period)} ({session.subjectCode}){/if}
					</button>
				{/each}
			</div>
		{/if}
		{#if classroom.timetableUpdatedAt}
			<!-- a new upload changes ?v=, so the browser never shows an old timetable -->
			{@const timetableUrl = `/api/public/classrooms/${classroom.id}/timetable?v=${Date.parse(classroom.timetableUpdatedAt)}`}
			<section class="mt-8">
				<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
					<h2 class="text-[20px] font-semibold">ตารางเรียน</h2>
					<a href={timetableUrl} target="_blank" rel="noopener" class="flex items-center gap-1 text-[14px] text-brand-600 hover:underline"
						><Maximize2 size={14} />เปิดรูปเต็ม</a
					>
				</div>
				<a href={timetableUrl} target="_blank" rel="noopener" class="card block overflow-hidden p-2">
					<img src={timetableUrl} alt="ตารางเรียนห้อง {classroom.name}" loading="lazy" class="w-full" />
				</a>
			</section>
		{/if}
	</div>

	<SessionPhotoModal
		bind:open={isPhotoModalOpen}
		sessionId={viewingPhoto?.sessionId ?? null}
		title={viewingPhoto?.title ?? 'รูปประกอบการเช็คชื่อ'}
		subtitle={viewingPhoto?.subtitle ?? ''}
	/>
{/if}
