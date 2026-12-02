<script lang="ts">
	// Which rooms have checked attendance in which periods on one day (public, no sign-in).
	import type { PublicOverview } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { rosterStore } from '#lib/stores/roster.svelte.js';
	import { addDaysToDateKey, formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import PageSkeleton from '#lib/components/PageSkeleton.svelte';
	import DatePicker from '#lib/components/DatePicker.svelte';
	import { ChevronLeft, ChevronRight, CircleAlert, LoaderCircle } from '@lucide/svelte';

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
	const currentPeriodNumber = $derived(boardDate === TODAY_KEY ? academicStore.getCurrentPeriod() : undefined);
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
		boardDate < TODAY_KEY
			? sortedPeriods.map((period) => period.number)
			: boardDate > TODAY_KEY
				? []
				: sortedPeriods.filter((period) => period.start <= new Date().toTimeString().slice(0, 5)).map((period) => period.number)
	);
	/** Periods that are past due but not checked, per room. */
	const getOverdueCount = (classroomId: string) =>
		duePeriodNumbers.filter((number) => number !== currentPeriodNumber && !sessionsByRoom.get(classroomId)?.has(number)).length;
	const roomSummary = $derived.by(() => {
		let complete = 0;
		let partial = 0;
		let none = 0;
		for (const classroom of rosterStore.classrooms) {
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
		rosterStore.classrooms.filter((classroom) => classroom.grade === grade).sort((first, second) => first.name.localeCompare(second.name, 'th'));
</script>

{#if !overview && !loadError}
	<PageSkeleton variant="board" />
{:else}
<section class="card reveal overflow-hidden" aria-labelledby="board-title">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
		<div>
			<h2 id="board-title" class="text-[20px] font-semibold">สถานะการเช็คชื่อรายห้อง</h2>
			<p class="mt-0.5 text-[15px] text-ink-faint">ช่องสีเขียว = เช็คชื่อคาบนั้นแล้ว (แสดงรหัสวิชา) · ขอบประเหลือง = เลยเวลาแล้วแต่ยังไม่เช็ค</p>
		</div>
		<div class="flex items-center gap-1">
			<button class="btn-ghost px-3" onclick={() => moveSchoolDay(-1)} aria-label="วันก่อนหน้า"><ChevronLeft size={18} /></button>
			<DatePicker bind:value={boardDate} label="วันที่" />
			<button class="btn-ghost px-3" onclick={() => moveSchoolDay(1)} disabled={boardDate >= TODAY_KEY} aria-label="วันถัดไป"><ChevronRight size={18} /></button>
		</div>
	</div>

	<div class="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-page/50 px-5 py-3 text-[15px]">
		<span class="font-medium text-ink">{formatThaiDate(fromDateKey(boardDate))}</span>
		<span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-present"></span>ครบทุกคาบที่ถึงเวลา <b class="figure">{roomSummary.complete}</b> ห้อง</span>
		<span class="flex items-center gap-2"><span class="size-3 rounded-sm bg-late"></span>เช็คบางคาบ <b class="figure">{roomSummary.partial}</b> ห้อง</span>
		<span class="flex items-center gap-2"><span class="size-3 rounded-sm border-2 border-line-strong bg-white"></span>ยังไม่เช็คเลย <b class="figure">{roomSummary.none}</b> ห้อง</span>
		{#if isLoading}<LoaderCircle size={16} class="animate-spin text-ink-faint" />{/if}
	</div>

	{#if loadError}
		<p class="m-5 rounded-lg bg-absent-50 px-3 py-2 text-[15px] text-absent-ink" role="alert">{loadError}</p>
	{:else}
		<div class="relative overflow-x-auto">
			<table class="w-full min-w-[640px] border-collapse">
				<thead>
					<tr>
						<th class="th w-36">ห้อง</th>
						{#each sortedPeriods as period (period.number)}
							<th class="th px-1 text-center {period.number === currentPeriodNumber ? 'text-mark-700' : ''}">
								<span class="block">คาบ {period.number}</span>
								<span class="mono block text-[12px] font-normal text-ink-faint">{period.start}</span>
							</th>
						{/each}
						<th class="th w-28 text-right">ค้างเช็ค</th>
						<th class="th w-24 text-right">ขาด (ครั้ง)</th>
					</tr>
				</thead>
				<tbody>
					{#each GRADES as grade}
						{@const classrooms = getClassroomsInGrade(grade)}
						{#if classrooms.length}
							<tr><td colspan={sortedPeriods.length + 3} class="bg-page/70 px-4 py-1.5 text-[14px] font-semibold text-ink-soft">ม.{grade}</td></tr>
							{#each classrooms as classroom (classroom.id)}
								{@const sessions = sessionsByRoom.get(classroom.id)}
								<tr class="border-t border-line">
									<td class="px-4 py-2">
										<a href="/report/room/{classroom.id}?date={boardDate}" class="font-display text-[17px] font-semibold text-ink hover:text-brand-700">{classroom.name}</a>
									</td>
									{#each sortedPeriods as period (period.number)}
										{@const session = sessions?.get(period.number)}
										{@const isOverdue = !session && duePeriodNumbers.includes(period.number) && period.number !== currentPeriodNumber}
										<td class="px-1 py-2 text-center">
											<span
												class="mx-auto flex h-9 max-w-20 items-center justify-center rounded-md text-[13px] font-medium
												{session ? 'bg-present-100 text-present-ink ring-1 ring-present/50 ring-inset' : isOverdue ? 'border border-dashed border-late text-late-ink' : 'border border-line text-ink-faint'}"
												title={session
													? `คาบ ${period.number} · ${session.subjectCode}${session.recordedBy ? ` · ครู${session.recordedBy}` : ''}`
													: `คาบ ${period.number} · ยังไม่เช็คชื่อ`}
											>
												{#if session}<span class="truncate px-1">{session.subjectCode}</span>{:else}<span aria-hidden="true">–</span><span class="sr-only">{isOverdue ? 'ยังไม่เช็ค' : 'ยังไม่ถึงเวลา'}</span>{/if}
											</span>
										</td>
									{/each}
									<td class="px-4 py-2 text-right">
										{#if getOverdueCount(classroom.id)}
											<span class="chip"><CircleAlert size={13} class="shrink-0 text-late" />{getOverdueCount(classroom.id)} คาบ</span>
										{:else}<span class="text-ink-faint">–</span>{/if}
									</td>
									<td class="px-4 py-2 text-right">
										{#if absentByRoom.get(classroom.id)}
											<span class="figure text-[17px] text-absent-ink">{absentByRoom.get(classroom.id)}</span>
										{:else}<span class="text-ink-faint">–</span>{/if}
									</td>
								</tr>
							{/each}
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>
{/if}
