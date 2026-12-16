<script lang="ts">
	// Which rooms have checked attendance in which periods on one day (public, no sign-in).
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import type { PublicOverview } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { formatPeriodLabel, formatSessionSubject, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { addDaysToDateKey, formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import HoverCard from '#lib/components/ui/HoverCard.svelte';
	import PeriodCard from '#lib/components/report/PeriodCard.svelte';
	import { ChevronLeft, ChevronRight, CircleAlert, LoaderCircle } from '@lucide/svelte';

	/** 'all', 'grade:4' or a classroom id. Bindable so AttendanceSummary and this board stay in sync. */
	let { scope = $bindable('all') }: { scope?: string } = $props();

	let boardDate = $state(TODAY_KEY);
	let overview = $state<PublicOverview | null>(null);
	let loadError = $state('');
	let isLoading = $state(false);

	$effect(() => {
		const date = boardDate;
		let isCurrent = true;
		isLoading = true;
		loadError = '';
		apiClient.request<PublicOverview>(`/public/overview?from=${date}&to=${date}&date=${date}`)
			.then((result) => isCurrent && (overview = result))
			.catch((error) => isCurrent && (loadError = (error as Error).message))
			.finally(() => isCurrent && (isLoading = false));
		return () => (isCurrent = false);
	});

	/** Previous / next weekday. */
	function moveSchoolDay(step: 1 | -1) {
		let date = addDaysToDateKey(boardDate, step);
		while ([0, 6].includes(fromDateKey(date).getDay())) date = addDaysToDateKey(date, step);
		boardDate = date;
	}

	const sortedPeriods = $derived([...academicStore.periods].sort((first, second) => first.start.localeCompare(second.start)));
	const boardHoliday = $derived(academicStore.getHoliday(boardDate));
	const currentPeriodNumber = $derived(boardDate === TODAY_KEY && !boardHoliday ? academicStore.getCurrentPeriod() : undefined);
	/** classroomId -> period -> session. */
	const sessionsByRoom = $derived.by(() => {
		const map = new Map<string, Map<number, PublicOverview['checkedOnDate'][number]>>();
		for (const session of overview?.checkedOnDate ?? []) {
			if (!map.has(session.classroomId)) {
				map.set(session.classroomId, new Map());
			}
			map.get(session.classroomId)!.set(session.period, session);
		}
		return map;
	});
	const absentByRoom = $derived.by(() => {
		const map = new Map<string, number>();
		for (const row of overview?.statusCounts ?? []) if (row.status === 'absent') {
			map.set(row.classroomId, (map.get(row.classroomId) ?? 0) + row.count);
		}
		return map;
	});
	/** Periods that have started on this day (all of them for a past day) — a room "should" have checked these. */
	const duePeriodNumbers = $derived(
		boardHoliday || boardDate > TODAY_KEY
			? []
			: boardDate < TODAY_KEY
				? sortedPeriods.map((period) => period.number)
				: sortedPeriods.filter((period) => period.start <= new Date().toTimeString().slice(0, 5)).map((period) => period.number)
	);
	/** Periods that are past due but not checked, per room. */
	const getOverdueCount = (classroomId: string) =>
		duePeriodNumbers.filter((number) => number !== currentPeriodNumber && !sessionsByRoom.get(classroomId)?.has(number)).length;
	const availableGrades = $derived(
		[...new Set(classroomStore.classrooms.map((classroom) => classroom.grade))].sort((first, second) => first - second)
	);
	const visibleClassrooms = $derived.by(() => {
		if (scope === 'all') {
			return classroomStore.classrooms;
		}
		if (scope.startsWith('grade:')) {
			const grade = Number(scope.slice(6));
			return classroomStore.classrooms.filter((classroom) => classroom.grade === grade);
		}
		return classroomStore.classrooms.filter((classroom) => classroom.id === scope);
	});
	const scopeLabel = $derived.by(() => {
		if (scope === 'all') {
			return '';
		}
		if (scope.startsWith('grade:')) {
			return `ม.${scope.slice(6)}`;
		}
		const roomName = classroomStore.getById(scope)?.name;
		return roomName ? `ห้อง ${roomName}` : '';
	});
	const roomSummary = $derived.by(() => {
		let complete = 0;
		let partial = 0;
		let none = 0;
		for (const classroom of visibleClassrooms) {
			const checkedCount = sessionsByRoom.get(classroom.id)?.size ?? 0;
			if (!checkedCount) {
				none++;
			} else if (duePeriodNumbers.every((number) => sessionsByRoom.get(classroom.id)!.has(number))) {
				complete++;
			} else {
				partial++;
			}
		}
		return { complete, partial, none };
	});
	const GRADES = [1, 2, 3, 4, 5, 6];
	const getClassroomsInGrade = (grade: number) =>
		visibleClassrooms.filter((classroom) => classroom.grade === grade).sort((first, second) => first.name.localeCompare(second.name, 'th'));

	type CheckedSession = PublicOverview['checkedOnDate'][number];
	type PeriodSpanCell = {
		startPeriod: (typeof sortedPeriods)[number];
		endPeriod: (typeof sortedPeriods)[number];
		span: number;
		session?: CheckedSession;
		isOverdue: boolean;
	};

	function isSameConsecutiveClass(first: CheckedSession, second: CheckedSession) {
		return first.subjectCode.toUpperCase() === second.subjectCode.toUpperCase() && first.recordedBy === second.recordedBy;
	}

	/** Group consecutive periods with the same subject & teacher into one continuous rectangle. */
	function buildPeriodCells(classroomId: string): PeriodSpanCell[] {
		const sessions = sessionsByRoom.get(classroomId);
		const cells: PeriodSpanCell[] = [];
		let index = 0;

		while (index < sortedPeriods.length) {
			const startPeriod = sortedPeriods[index]!;
			const session = sessions?.get(startPeriod.number);

			if (session) {
				let endIndex = index;
				if (!isHomeroomPeriod(startPeriod.number)) {
					while (endIndex + 1 < sortedPeriods.length) {
						const nextPeriod = sortedPeriods[endIndex + 1]!;
						const nextSession = sessions?.get(nextPeriod.number);
						if (isHomeroomPeriod(nextPeriod.number) || !nextSession || !isSameConsecutiveClass(session, nextSession)) {
							break;
						}
						endIndex++;
					}
				}
				cells.push({
					startPeriod,
					endPeriod: sortedPeriods[endIndex]!,
					span: endIndex - index + 1,
					session,
					isOverdue: false
				});
				index = endIndex + 1;
			} else {
				const isOverdue = duePeriodNumbers.includes(startPeriod.number) && startPeriod.number !== currentPeriodNumber;
				cells.push({
					startPeriod,
					endPeriod: startPeriod,
					span: 1,
					isOverdue
				});
				index++;
			}
		}

		return cells;
	}
</script>

{#if !overview && !loadError}
	<PageSkeleton variant="board" />
{:else}
<section class="card reveal overflow-hidden" aria-labelledby="board-title">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
		<div>
			<h2 id="board-title" class="text-title font-semibold">
				สถานะการเช็คชื่อรายห้อง{#if scopeLabel} · {scopeLabel}{/if}
			</h2>
			<p class="mt-0.5 text-body text-ink-faint md:hidden">แถบสีเขียว = คาบที่เช็คแล้ว · สีเหลือง = เลยเวลาแต่ยังไม่เช็ค · แตะห้องเพื่อดูรายละเอียด</p>
			<p class="mt-0.5 text-body text-ink-faint max-md:hidden">ช่องสีเขียว = เช็คชื่อคาบนั้นแล้ว (แสดงรหัสวิชา) · ขอบประเหลือง = เลยเวลาแล้วแต่ยังไม่เช็ค · ชี้หรือแตะช่องเพื่อดูรายละเอียดคาบ · กดชื่อห้องเพื่อดูรายงานห้อง</p>
		</div>
		<div class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
			{#if availableGrades.length > 1}
				<ToggleGroup.Root type="single" class="tab-strip" aria-label="กรองระดับชั้น" bind:value={scope}>
					<ToggleGroup.Item value="all">ทั้งหมด</ToggleGroup.Item>
					{#each availableGrades as grade (grade)}
						<ToggleGroup.Item value="grade:{grade}">ม.{grade}</ToggleGroup.Item>
					{/each}
				</ToggleGroup.Root>
			{/if}
			<div class="flex items-center gap-1">
				<Button variant="outline" class="px-3" onclick={() => moveSchoolDay(-1)} aria-label="วันก่อนหน้า"><ChevronLeft size={18} /></Button>
				<DatePicker bind:value={boardDate} label="วันที่" />
				<Button variant="outline" class="px-3" onclick={() => moveSchoolDay(1)} disabled={boardDate >= TODAY_KEY} aria-label="วันถัดไป"><ChevronRight size={18} /></Button>
			</div>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-page/50 px-5 py-3 text-body">
		<span class="font-medium text-ink">{formatThaiDate(fromDateKey(boardDate))}</span>
		{#if boardHoliday}
			<Badge>วันหยุดโรงเรียน · {boardHoliday.name}</Badge>
		{:else}
			<span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-present"></span>ครบทุกคาบที่ถึงเวลา <b class="figure">{roomSummary.complete}</b> ห้อง</span>
			<span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-late"></span>เช็คบางคาบ <b class="figure">{roomSummary.partial}</b> ห้อง</span>
			<span class="flex items-center gap-2"><span class="size-3 rounded-sm border-2 border-line-strong bg-white"></span>ยังไม่เช็คเลย <b class="figure">{roomSummary.none}</b> ห้อง</span>
		{/if}
		{#if isLoading}<LoaderCircle size={16} class="animate-spin text-ink-faint" />{/if}
	</div>

	{#if loadError}
		<Alert class="m-5">{loadError}</Alert>
	{:else}
		<!-- Phones: one tappable row per room instead of the wide room × period table -->
		<ul class="divide-y divide-line md:hidden" aria-label="สถานะการเช็คชื่อรายห้อง">
			{#each GRADES as grade}
				{@const classrooms = getClassroomsInGrade(grade)}
				{#if classrooms.length && scope === 'all'}
					<li class="bg-page/70 px-4 py-1.5 text-small font-semibold text-ink-soft">ม.{grade}</li>
				{/if}
				{#each classrooms as classroom (classroom.id)}
					{@const checkedCount = sessionsByRoom.get(classroom.id)?.size ?? 0}
					{@const overdueCount = getOverdueCount(classroom.id)}
					{@const absentCount = absentByRoom.get(classroom.id) ?? 0}
					<li>
						<a href="/report/room/{classroom.id}?date={boardDate}" class="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-page/70">
							<span class="w-16 shrink-0 font-display text-lead font-semibold text-ink">{classroom.name}</span>
							<span class="min-w-0 flex-1">
								<span class="block text-small text-ink-soft">
									เช็คแล้ว <span class="font-semibold text-ink tabular-nums">{checkedCount}/{sortedPeriods.length}</span> คาบ
								</span>
								<!-- one tick per period: green = checked, dashed = past due -->
								<span class="mt-1 flex gap-0.5" aria-hidden="true">
									{#each sortedPeriods as period (period.number)}
										{@const isChecked = sessionsByRoom.get(classroom.id)?.has(period.number)}
										{@const isOverdue = !isChecked && duePeriodNumbers.includes(period.number) && period.number !== currentPeriodNumber}
										<span
											class="h-1.5 flex-1 rounded-full {isChecked ? 'bg-present' : isOverdue ? 'bg-late/60' : 'bg-line'} {period.number === currentPeriodNumber
												? 'outline-2 outline-offset-1 outline-mark-400'
												: ''}"
										></span>
									{/each}
								</span>
							</span>
							<span class="flex shrink-0 flex-col items-end gap-1">
								{#if overdueCount}
									<Badge><CircleAlert size={13} class="shrink-0 text-late" />ค้าง {overdueCount}</Badge>
								{/if}
								{#if absentCount}
									<span class="text-caption font-semibold text-absent-ink tabular-nums">ขาด {absentCount}</span>
								{/if}
							</span>
							<ChevronRight size={16} class="shrink-0 text-ink-faint" />
						</a>
					</li>
				{/each}
			{/each}
		</ul>
		<div class="relative overflow-x-auto max-md:hidden">
			<Table.Root class="w-full min-w-[700px] border-collapse">
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-36">ห้อง</Table.Head>
						{#each sortedPeriods as period (period.number)}
							<Table.Head class={`px-1 text-center ${period.number === currentPeriodNumber ? 'text-mark-700' : ''}`}>
								<span class="block whitespace-nowrap">{formatPeriodLabel(period.number)}</span>
								<span class="mono block text-micro font-normal text-ink-faint">{period.start}</span>
							</Table.Head>
						{/each}
						<Table.Head class="w-28 text-right">ค้างเช็ค</Table.Head>
						<Table.Head class="w-24 text-right">ขาด (ครั้ง)</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each GRADES as grade}
						{@const classrooms = getClassroomsInGrade(grade)}
						{#if classrooms.length}
							{#if scope === 'all'}
								<Table.Row><Table.Cell variant="plain" colspan={sortedPeriods.length + 3} class="bg-page/70 px-4 py-1.5 text-small font-semibold text-ink-soft">ม.{grade}</Table.Cell></Table.Row>
							{/if}
							{#each classrooms as classroom (classroom.id)}
								<Table.Row class="border-t border-line">
									<Table.Cell variant="plain" class="px-4 py-2">
										<a
											href="/report/room/{classroom.id}?date={boardDate}"
											class="group inline-flex min-h-10 items-center gap-0.5 font-display text-lead font-semibold text-ink underline decoration-mark-400 decoration-2 underline-offset-4 hover:decoration-ink"
											title="ดูรายงานห้อง {classroom.name}"
											>{classroom.name}<ChevronRight size={15} class="text-ink-faint transition-transform group-hover:translate-x-0.5" /></a
										>
									</Table.Cell>
									{#each buildPeriodCells(classroom.id) as cell (cell.startPeriod.number)}
										{@const isHomeroomCell = isHomeroomPeriod(cell.startPeriod.number)}
										{@const periodRangeLabel =
											cell.span > 1
												? `คาบ ${cell.startPeriod.number}–${cell.endPeriod.number} (${cell.startPeriod.start}–${cell.endPeriod.end})`
												: formatPeriodLabel(cell.startPeriod.number)}
										{@const sessionDisplay = cell.session ? formatSessionSubject(cell.startPeriod.number, cell.session.subjectCode) : ''}
										<Table.Cell variant="plain" colspan={cell.span} class="px-1.5 py-2 text-center">
											<HoverCard
												class="flex h-10 w-full min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-caption font-medium transition-shadow hover:ring-2 hover:ring-ink/40
												{cell.session ? 'bg-present-100 text-present-ink ring-1 ring-present/50 ring-inset' : cell.isOverdue ? 'border border-dashed border-late text-late-ink' : 'border border-line text-ink-faint'}"
												label={cell.session
													? isHomeroomCell
														? `โฮมรูม (${cell.startPeriod.start}–${cell.startPeriod.end})${cell.session.recordedBy ? ` · ครู ${cell.session.recordedBy}` : ''}`
														: `${periodRangeLabel} · ${cell.session.subjectCode}${cell.session.recordedBy ? ` · ครู ${cell.session.recordedBy}` : ''}`
													: `${formatPeriodLabel(cell.startPeriod.number)} · ยังไม่เช็คชื่อ`}
											>
												{#snippet trigger()}
												{#if cell.session}
													<span class="truncate">{sessionDisplay}</span>
													{#if cell.span > 1}
														<span class="shrink-0 rounded bg-present/20 px-1.5 py-0.5 text-[11px] font-semibold text-present-ink">
															{cell.span} คาบ
														</span>
													{/if}
												{:else}
													<span aria-hidden="true">–</span>
												{/if}
												{/snippet}
												<PeriodCard
													classroomId={classroom.id}
													classroomName={classroom.name}
													grade={classroom.grade}
													date={boardDate}
													periods={sortedPeriods.slice(sortedPeriods.indexOf(cell.startPeriod), sortedPeriods.indexOf(cell.startPeriod) + cell.span)}
													isOverdue={cell.isOverdue}
												/>
											</HoverCard>
										</Table.Cell>
									{/each}
									<Table.Cell variant="plain" class="px-4 py-2 text-right">
										{#if getOverdueCount(classroom.id)}
											<Badge><CircleAlert size={13} class="shrink-0 text-late" />{getOverdueCount(classroom.id)} คาบ</Badge>
										{:else}<span class="text-ink-faint">–</span>{/if}
									</Table.Cell>
									<Table.Cell variant="plain" class="px-4 py-2 text-right">
										{#if absentByRoom.get(classroom.id)}
											<span class="figure text-lead text-absent-ink">{absentByRoom.get(classroom.id)}</span>
										{:else}<span class="text-ink-faint">–</span>{/if}
									</Table.Cell>
								</Table.Row>
							{/each}
						{/if}
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	{/if}
</section>
{/if}
