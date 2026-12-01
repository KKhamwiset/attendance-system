<script lang="ts">
	// Public: one student's attendance over a date range, by day and period.
	import { page } from '$app/state';
	import {
		app,
		PERIODS,
		STATUS,
		STATUS_CELL_CLASS,
		TODAY_KEY,
		addDaysToDateKey,
		countStatuses,
		formatShortThaiDate,
		getAttendanceRate,
		type Status,
		type StudentReport
	} from '#lib/store.svelte.js';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import { ArrowLeft, DoorOpen, LoaderCircle } from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const RANGE_PRESETS = [
		{ label: '7 วัน', days: 7 },
		{ label: '30 วัน', days: 30 },
		{ label: '90 วัน', days: 90 }
	];

	let fromDate = $state(addDaysToDateKey(TODAY_KEY, -29));
	let toDate = $state(TODAY_KEY);
	let report = $state<StudentReport | null>(null);
	let isLoading = $state(true);
	let errorMessage = $state('');

	$effect(() => {
		const studentId = page.params.id!;
		const [rangeStart, rangeEnd] = fromDate <= toDate ? [fromDate, toDate] : [toDate, fromDate];
		let isCurrent = true;
		isLoading = true;
		errorMessage = '';
		app
			.request<StudentReport>(`/public/students/${studentId}?from=${rangeStart}&to=${rangeEnd}`)
			.then((result) => isCurrent && (report = result))
			.catch((error: Error) => isCurrent && (errorMessage = error.message))
			.finally(() => isCurrent && (isLoading = false));
		return () => (isCurrent = false);
	});

	function selectPreset(days: number) {
		toDate = TODAY_KEY;
		fromDate = addDaysToDateKey(TODAY_KEY, -(days - 1));
	}

	const statusCounts = $derived(countStatuses(report?.records.map((record) => record.status) ?? []));
	const attendanceRate = $derived(getAttendanceRate(statusCounts));
	/** Records grouped by date (newest first): { date, byPeriod: period -> record }. */
	const days = $derived.by(() => {
		const recordsByDate = new Map<string, Map<number, StudentReport['records'][number]>>();
		for (const record of report?.records ?? []) {
			if (!recordsByDate.has(record.date)) recordsByDate.set(record.date, new Map());
			recordsByDate.get(record.date)!.set(record.period, record);
		}
		return [...recordsByDate.entries()].map(([date, byPeriod]) => ({ date, byPeriod }));
	});
</script>

<svelte:head><title>{report ? `${report.student.firstName} ${report.student.lastName}` : 'รายงานนักเรียน'} · รายงานการเช็คชื่อ</title></svelte:head>

<button class="mb-4 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800" onclick={() => history.back()}>
	<ArrowLeft size={16} />กลับ
</button>

{#if errorMessage && !report}
	<div class="card p-10 text-center text-[13px] text-slate-500">{errorMessage === 'ไม่พบข้อมูล' ? 'ไม่พบนักเรียนคนนี้' : errorMessage}</div>
{:else if !report}
	<div class="flex items-center justify-center gap-2 py-20 text-[13px] text-slate-500"><LoaderCircle size={18} class="animate-spin" />กำลังโหลด…</div>
{:else}
	{@const student = report.student}
	<section class="card mb-5 p-5">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="min-w-0">
				<p class="text-[12px] text-slate-500">รายงานการเช็คชื่อของ</p>
				<h1 class="mt-0.5 text-[24px] leading-tight font-semibold">{student.prefix}{student.firstName} {student.lastName}</h1>
				<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
					<span>รหัส <span class="mono text-slate-700">{student.code}</span></span>
					<span>เลขที่ {student.number}</span>
					<a href="/report/room/{student.classroom.id}" class="flex items-center gap-1 text-brand-600 hover:underline"
						><DoorOpen size={14} />ห้อง {student.classroom.name}</a
					>
				</p>
			</div>
			<div class="text-right">
				<p class="text-[12px] text-slate-500">อัตราการมาเรียน</p>
				<p class="figure text-[30px] leading-tight {attendanceRate === null ? 'text-slate-300' : ''}">{attendanceRate === null ? '—' : `${attendanceRate}%`}</p>
			</div>
		</div>

		<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
			<dl class="flex gap-5">
				{#each STATUS_ORDER as status}
					<div>
						<dt class="flex items-center gap-1.5 text-[11px] text-slate-500"><span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}</dt>
						<dd class="figure text-[22px] leading-tight {statusCounts[status] === 0 ? 'text-slate-300' : ''}">{statusCounts[status]}</dd>
					</div>
				{/each}
			</dl>
			<p class="text-[12px] text-slate-500">นับเป็นรายคาบ · {report.records.length} คาบที่มีการเช็คชื่อ</p>
		</div>
		<div class="mt-3"><StatusBar counts={statusCounts} height="h-2" /></div>
	</section>

	<!-- Date range -->
	<div class="mb-3 flex flex-wrap items-center gap-2">
		{#each RANGE_PRESETS as preset}
			<button class="btn-ghost h-8 px-3 text-[12px]" onclick={() => selectPreset(preset.days)}>{preset.label}</button>
		{/each}
		<span class="ml-1 flex items-center gap-2 text-[13px] text-slate-500">
			<input type="date" class="input h-8 w-auto py-0 text-[13px]" aria-label="ตั้งแต่วันที่" max={TODAY_KEY} bind:value={fromDate} />
			ถึง
			<input type="date" class="input h-8 w-auto py-0 text-[13px]" aria-label="ถึงวันที่" max={TODAY_KEY} bind:value={toDate} />
		</span>
		{#if isLoading}<LoaderCircle size={16} class="animate-spin text-slate-400" />{/if}
	</div>

	<section class="card overflow-hidden">
		<div class="overflow-x-auto">
			<table class="w-full min-w-[640px]">
				<thead>
					<tr>
						<th class="th w-40">วันที่</th>
						{#each PERIODS as period}<th class="th text-center">คาบ {period.number}</th>{/each}
					</tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each days as day (day.date)}
						<tr>
							<td class="td text-[13px] whitespace-nowrap text-slate-700">{formatShortThaiDate(day.date)}</td>
							{#each PERIODS as period}
								{@const record = day.byPeriod.get(period.number)}
								<td class="px-1 py-1.5 text-center">
									{#if record}
										<span
											class="inline-flex h-7 min-w-12 items-center justify-center rounded-md px-2 text-[12px] font-medium {STATUS_CELL_CLASS[record.status]}"
											title="{record.subjectCode} · {STATUS[record.status].label}">{STATUS[record.status].shortLabel}</span
										>
									{:else}
										<span class="text-[12px] text-slate-300">–</span>
									{/if}
								</td>
							{/each}
						</tr>
					{:else}
						<tr><td colspan={PERIODS.length + 1} class="px-5 py-12 text-center text-[13px] text-slate-500">ไม่มีการเช็คชื่อในช่วงวันที่เลือก</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
	<p class="mt-2 text-[12px] text-slate-400">ชี้ที่ช่องเพื่อดูรหัสวิชาของคาบนั้น</p>
{/if}
