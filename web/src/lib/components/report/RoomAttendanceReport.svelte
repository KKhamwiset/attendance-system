<script lang="ts">
	// Public: one classroom's attendance for a chosen day — every student x every period.
	import * as Table from '#lib/components/ui/table/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import type { AttendanceSession, ClassroomReport } from '#lib/types.js';
	import { ApiError, apiClient } from '#lib/stores/api.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { STATUS, STATUS_CELL_CLASS, formatPeriodLabel, getFullName, isHomeroomPeriod, getRoomLocation } from '#lib/utils/attendance.js';
	import { TODAY_KEY, addDaysToDateKey, formatThaiDate, fromDateKey } from '#lib/utils/date.js';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import SessionPhotoModal from '#lib/components/report/SessionPhotoModal.svelte';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { Camera, ChevronLeft, ChevronRight, FileDown, LoaderCircle, MapPin, Maximize2, StickyNote, Users } from '@lucide/svelte';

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
	let staffSessions = $state<AttendanceSession[]>([]);
	const staffPhotoSessions = $derived(staffSessions.filter((session) => session.hasPhoto));
	const staffNoteSessions = $derived(staffSessions.filter((session) => Boolean(session.note?.trim())));
	let viewingPhoto = $state<{ sessionId: string; title: string; subtitle: string } | null>(null);
	let isPhotoModalOpen = $state(false);
	let isLoading = $state(true);
	let errorMessage = $state('');

	$effect(() => {
		const targetClassroomId = classroomId;
		const date = selectedDate;
		const isStaff = authStore.role === 'admin' || authStore.role === 'teacher';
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
						staffSessions = sessions;
					}
				})
				.catch(() => {
					if (isCurrent) {
						staffSessions = [];
					}
				});
		} else {
			staffSessions = [];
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

	// The server renders each PDF; the browser's own viewer opens it in a new tab.
	const pdfLinks = $derived([
		{ label: 'หนังสือรายงาน', href: `/api/public/classrooms/${classroomId}/pdf?date=${selectedDate}` },
		{ label: 'แบบสำรวจ', href: `/api/public/classrooms/${classroomId}/survey?date=${selectedDate}` }
	]);

	// The per-student summary covers a range: the chosen day's month so far unless the reader picks other dates.
	// The pickers keep it within the API's 366-day cap.
	let isSummaryOpen = $state(false);
	let summaryFrom = $state('');
	let summaryTo = $state('');
	$effect(() => {
		summaryFrom = `${selectedDate.slice(0, 8)}01`;
		summaryTo = selectedDate;
	});
	const summaryToMax = $derived(addDaysToDateKey(summaryFrom, 365) < TODAY_KEY ? addDaysToDateKey(summaryFrom, 365) : TODAY_KEY);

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
	<div class="card p-10 text-center text-body text-ink-faint">{errorMessage}</div>
{:else if !report}
	<PageSkeleton variant="table" />
{:else}
	{@const classroom = report.classroom}
	<div class="reveal">
		<section class="mb-5 flex flex-wrap items-end justify-between gap-4">
			<div>
				{#if embedded}
					<h3 class="text-title leading-tight font-semibold">รายชื่อนักเรียนห้อง {classroom.name} รายคาบ</h3>
				{:else}
					<h1 class="text-display leading-tight font-semibold">รายงานห้อง {classroom.name}</h1>
				{/if}
				<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink-faint">
					{#if getRoomLocation(classroom.room)}<span class="flex items-center gap-1"><MapPin size={14} />{getRoomLocation(classroom.room)}</span>{/if}
					<span class="flex items-center gap-1"><Users size={14} />{report.students.length} คน</span>
					<span>เช็คแล้ว {report.sessions.length}/{academicStore.periods.length} คาบ</span>
				</p>
			</div>
			<!-- Day picker -->
			<div class="flex items-center gap-1.5">
				<Button
					variant="outline"
					class="w-11 px-0"
					aria-label="วันก่อนหน้า"
					onclick={() => (selectedDate = addDaysToDateKey(selectedDate, -1))}><ChevronLeft size={18} /></Button>
				<DatePicker bind:value={selectedDate} label="เลือกวันที่" />
				<Button
					variant="outline"
					class="w-11 px-0"
					aria-label="วันถัดไป"
					disabled={selectedDate >= TODAY_KEY}
					onclick={() => (selectedDate = addDaysToDateKey(selectedDate, 1))}><ChevronRight size={18} /></Button>
				{#if selectedDate !== TODAY_KEY}
					<Button variant="outline" class="px-3.5 text-small" onclick={() => (selectedDate = TODAY_KEY)}>วันนี้</Button>
				{/if}
			</div>
		</section>

		<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
			<p class="flex items-center gap-2 text-lead font-medium text-ink-soft">
				{formatThaiDate(fromDateKey(selectedDate))}
				{#if isLoading}<LoaderCircle size={15} class="animate-spin text-ink-faint" />{/if}
			</p>
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="ดาวน์โหลด PDF">
				{#each pdfLinks as link (link.label)}
					<Button variant="outline" href={link.href} target="_blank" rel="noopener" class="px-3 text-small"><FileDown size={15} />{link.label}</Button>
				{/each}
				<Popover.Root bind:open={isSummaryOpen}>
					<Popover.Trigger class={`${buttonVariants({ variant: 'outline' })} px-3 text-small`}><FileDown size={15} />สรุปช่วงวันที่</Popover.Trigger>
					<Popover.Content align="end" class="w-[300px] border-ink">
						<p class="text-lead font-semibold">สรุปการมาเรียนรายคน</p>
						<p class="mt-0.5 text-small text-ink-faint">จำนวนครั้งที่มา สาย ขาด ลา ของนักเรียนแต่ละคนในช่วงที่เลือก</p>
						<div class="mt-3 grid gap-2">
							<DatePicker bind:value={summaryFrom} min={addDaysToDateKey(summaryTo, -365)} max={summaryTo} label="ตั้งแต่วันที่" align="left" />
							<DatePicker bind:value={summaryTo} min={summaryFrom} max={summaryToMax} label="ถึงวันที่" align="left" />
						</div>
						<Button
							href="/api/public/classrooms/{classroomId}/summary?from={summaryFrom}&to={summaryTo}"
							target="_blank"
							rel="noopener"
							class="mt-4 w-full justify-center"
							onclick={() => (isSummaryOpen = false)}><FileDown size={16} />เปิด PDF สรุป</Button>
					</Popover.Content>
				</Popover.Root>
			</div>
			<p class="w-full text-caption text-ink-faint md:hidden">เลื่อนตารางซ้าย–ขวาเพื่อดูครบ {academicStore.periods.length} คาบ</p>
		</div>

		<section class="card overflow-hidden">
			<div class="overflow-x-auto">
				<Table.Root class="w-full min-w-[760px]">
					<Table.Header>
						<Table.Row>
							<Table.Head class="w-1 align-top whitespace-nowrap">เลขที่</Table.Head>
							<Table.Head class="sticky left-0 z-[1] bg-page align-top whitespace-nowrap shadow-[1px_0_0_var(--color-line)] md:static md:bg-page/70 md:shadow-none">ชื่อ - สกุล</Table.Head>
							{#each academicStore.periods as period}
								{@const session = sessionByPeriod.get(period.number)}
								<Table.Head class="text-center align-top whitespace-nowrap">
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
								</Table.Head>
							{/each}
						</Table.Row>
					</Table.Header>
					<Table.Body class="divide-y divide-line">
						{#each report.students as student (student.id)}
							<Table.Row class="group hover:bg-page/70">
								<Table.Cell class="mono text-ink-faint">{student.number}</Table.Cell>
								<Table.Cell class="sticky left-0 z-[1] bg-white whitespace-nowrap shadow-[1px_0_0_var(--color-line)] group-hover:bg-page md:static md:bg-transparent md:shadow-none md:group-hover:bg-transparent">
									<a href="/report/student/{student.id}" class="font-medium text-ink hover:text-brand-700 hover:underline">{getFullName(student)}</a>
								</Table.Cell>
								{#each academicStore.periods as period}
									{@const status = sessionByPeriod.get(period.number)?.records[student.id]}
									<Table.Cell variant="plain" class="px-1 py-1.5 text-center">
										{#if status}
											<span class="inline-flex h-9 min-w-11 items-center justify-center rounded-md px-2 text-small font-medium {STATUS_CELL_CLASS[status]}"
												>{STATUS[status].shortLabel}</span
											>
										{:else}
											<span class="text-small text-ink-faint">–</span>
										{/if}
									</Table.Cell>
								{/each}
							</Table.Row>
						{:else}
							<Table.Row><Table.Cell variant="plain" colspan={academicStore.periods.length + 2} class="px-5 py-12 text-center text-body text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</Table.Cell></Table.Row>
						{/each}
					</Table.Body>
					{#if report.students.length}
						<Table.Footer>
							<Table.Row class="border-t border-line-strong bg-page/60">
								<Table.Cell variant="plain"></Table.Cell>
								<Table.Cell class="sticky left-0 z-[1] bg-page text-small font-medium whitespace-nowrap text-ink-soft shadow-[1px_0_0_var(--color-line)] md:static md:bg-transparent md:shadow-none">มาเรียน (รวมมาสาย)</Table.Cell>
								{#each academicStore.periods as period}
									{@const presentCount = countPresent(period.number)}
									<Table.Cell class="text-center text-small text-ink-soft">{presentCount === null ? '–' : `${presentCount}/${report.students.length}`}</Table.Cell>
								{/each}
							</Table.Row>
						</Table.Footer>
					{/if}
				</Table.Root>
			</div>
		</section>
		{#if report.sessions.length}
			<p class="mt-2 text-small text-ink-faint">
				ผู้เช็คชื่อ: {report.sessions.map((session) => `${formatPeriodLabel(session.period)} ${session.recordedBy ?? '—'}`).join(' · ')}
			</p>
		{/if}
		{#if (authStore.role === 'admin' || authStore.role === 'teacher') && staffPhotoSessions.length}
			<div class="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-page/50 px-4 py-3">
				<span class="flex items-center gap-1.5 text-small font-medium text-ink-soft">
					<Camera size={15} class="text-brand-700" />รูปประกอบการเช็คชื่อ:
				</span>
				{#each staffPhotoSessions as session (session.id)}
					<Button
						variant="row"
						onclick={() => openPhotoModal(session)}
					>
						<Camera size={13} class="shrink-0 text-brand-700" />
						{formatPeriodLabel(session.period)}{#if !isHomeroomPeriod(session.period)} ({session.subjectCode}){/if}
					</Button>
				{/each}
			</div>
		{/if}
		{#if (authStore.role === 'admin' || authStore.role === 'teacher') && staffNoteSessions.length}
			<div class="mt-3 rounded-xl border border-line bg-page/50 px-4 py-3">
				<p class="mb-2 flex items-center gap-1.5 text-small font-medium text-ink-soft">
					<StickyNote size={15} class="text-brand-700" />บันทึกโฮมรูมและหมายเหตุคาบเรียน (เฉพาะครูและผู้ดูแล)
				</p>
				<ul class="space-y-1.5 text-small text-ink-soft">
					{#each staffNoteSessions as session (session.id)}
						<li>
							<span class="font-medium text-ink">
								{formatPeriodLabel(session.period)}{#if !isHomeroomPeriod(session.period)} ({session.subjectCode}){/if}:
							</span>
							{session.note}
							{#if session.recordedBy}<span class="text-ink-faint"> — ครู {session.recordedBy}</span>{/if}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if classroom.timetableUpdatedAt}
			<!-- a new upload changes ?v=, so the browser never shows an old timetable -->
			{@const timetableUrl = `/api/public/classrooms/${classroom.id}/timetable?v=${Date.parse(classroom.timetableUpdatedAt)}`}
			<section class="mt-8">
				<div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
					<h2 class="text-title font-semibold">ตารางเรียน</h2>
					<a href={timetableUrl} target="_blank" rel="noopener" class="flex min-h-10 items-center gap-1 text-small text-brand-600 hover:underline"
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
