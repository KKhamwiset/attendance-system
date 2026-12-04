<script lang="ts">
	// Public: one student's attendance over a date range, by day and period.
	import * as Table from '#lib/components/ui/table/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { page } from '$app/state';
	import type { Status, StudentReport } from '#lib/types.js';
	import { ApiError, apiClient } from '#lib/stores/api.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { STATUS, STATUS_CELL_CLASS, countStatuses, formatPeriodLabel, formatSessionSubject, getAttendanceRate } from '#lib/utils/attendance.js';
	import { TODAY_KEY, addDaysToDateKey, formatShortThaiDate } from '#lib/utils/date.js';
	import StatusBar from '#lib/components/ui/StatusBar.svelte';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import { ArrowLeft, DoorOpen, FileDown, LoaderCircle } from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const RANGE_PRESETS = [
		{ label: '7 วัน', days: 7 },
		{ label: '90 วัน', days: 90 },
		{ label: '180 วัน', days: 180 },
		{ label: '365 วัน', days: 365 } // the API caps a range at 366 days
	];

	// Opens on the 90-day preset, so one pill is always lit on arrival.
	let fromDate = $state(addDaysToDateKey(TODAY_KEY, -89));
	let toDate = $state(TODAY_KEY);
	let report = $state<StudentReport | null>(null);
	let isLoading = $state(true);
	let errorMessage = $state('');

	const range = $derived(fromDate <= toDate ? { from: fromDate, to: toDate } : { from: toDate, to: fromDate });

	$effect(() => {
		const studentId = page.params.id!;
		const { from: rangeStart, to: rangeEnd } = range;
		let isCurrent = true;
		isLoading = true;
		errorMessage = '';
		apiClient
			.request<StudentReport>(`/public/students/${studentId}?from=${rangeStart}&to=${rangeEnd}`)
			.then((result) => isCurrent && (report = result))
			.catch((error: Error) => isCurrent && (errorMessage = error instanceof ApiError && error.status === 404 ? 'ไม่พบนักเรียนคนนี้' : error.message))
			.finally(() => isCurrent && (isLoading = false));
		return () => (isCurrent = false);
	});

	function selectPreset(days: number) {
		toDate = TODAY_KEY;
		fromDate = addDaysToDateKey(TODAY_KEY, -(days - 1));
	}
	const activePresetDays = $derived(
		toDate === TODAY_KEY ? (RANGE_PRESETS.find((preset) => fromDate === addDaysToDateKey(TODAY_KEY, -(preset.days - 1)))?.days ?? null) : null
	);

	const statusCounts = $derived(countStatuses(report?.records.map((record) => record.status) ?? []));
	const attendanceRate = $derived(getAttendanceRate(statusCounts));
	/** Records grouped by date (newest first): { date, byPeriod: period -> record }. */
	const days = $derived.by(() => {
		const recordsByDate = new Map<string, Map<number, StudentReport['records'][number]>>();
		for (const record of report?.records ?? []) {
			if (!recordsByDate.has(record.date)) {
				recordsByDate.set(record.date, new Map());
			}
			recordsByDate.get(record.date)!.set(record.period, record);
		}
		return [...recordsByDate.entries()].map(([date, byPeriod]) => ({ date, byPeriod }));
	});
</script>

<svelte:head><title>{report ? `${report.student.firstName} ${report.student.lastName}` : 'รายงานนักเรียน'} · รายงานการเช็คชื่อ</title></svelte:head>

<button class="back-link" onclick={() => history.back()}>
	<ArrowLeft size={16} />กลับ
</button>

{#if errorMessage && !report}
	<div class="card p-10 text-center text-body text-ink-faint">{errorMessage}</div>
{:else if !report}
	<PageSkeleton variant="table" />
{:else}
	{@const student = report.student}
<div class="reveal">
	<section class="card mb-5 p-5">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div class="min-w-0">
				<h1 class="text-display leading-tight font-semibold">{student.prefix}{student.firstName} {student.lastName}</h1>
				<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink-faint">
					<span>รหัส <span class="mono text-ink-soft">{student.code}</span></span>
					<span>เลขที่ {student.number}</span>
					<a href="/report/room/{student.classroom.id}" class="flex min-h-10 items-center gap-1 text-brand-600 hover:underline"
						><DoorOpen size={14} />ห้อง {student.classroom.name}</a
					>
				</p>
			</div>
			<div class="text-left sm:text-right">
				<p class="text-small text-ink-faint">อัตราการมาเรียน</p>
				<p class="figure text-[34px] leading-tight {attendanceRate === null ? 'text-ink-faint' : ''}">{attendanceRate === null ? '—' : `${attendanceRate}%`}</p>
			</div>
		</div>

		<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
			<dl class="flex gap-5">
				{#each STATUS_ORDER as status}
					<div>
						<dt class="flex items-center gap-1.5 text-caption text-ink-faint"><span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}</dt>
						<dd class="figure text-display leading-tight {statusCounts[status] === 0 ? 'text-ink-faint' : ''}">{statusCounts[status]}</dd>
					</div>
				{/each}
			</dl>
			<p class="text-small text-ink-faint">นับเป็นรายคาบ · {report.records.length} คาบที่มีการเช็คชื่อ</p>
		</div>
		<div class="mt-3"><StatusBar counts={statusCounts} height="h-2" /></div>
	</section>

	<!-- Date range -->
	<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
		<div class="flex flex-wrap items-center gap-2">
			<ToggleGroup.Root
				type="single"
				class="tab-strip"
				aria-label="ช่วงวันที่ลัด"
				value={activePresetDays ? String(activePresetDays) : ''}
				onValueChange={(nextDays) => selectPreset(Number(nextDays))}
			>
				{#each RANGE_PRESETS as preset}
					<ToggleGroup.Item value={String(preset.days)}>{preset.label}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
			<span class="flex flex-wrap items-center gap-2 text-body text-ink-faint sm:ml-1">
				<DatePicker bind:value={fromDate} max={toDate} label="ตั้งแต่วันที่" align="left" />
				ถึง
				<DatePicker bind:value={toDate} min={fromDate} label="ถึงวันที่" />
			</span>
			{#if isLoading}<LoaderCircle size={16} class="animate-spin text-ink-faint" />{/if}
		</div>
		<!-- the server renders the PDF; the browser's own viewer opens it in a new tab -->
		<Button
			variant="outline"
			href="/api/public/students/{page.params.id}/pdf?from={range.from}&to={range.to}"
			target="_blank"
			rel="noopener"
			class="px-3.5 text-small"><FileDown size={16} />PDF</Button>
		<p class="w-full text-caption text-ink-faint md:hidden">เลื่อนตารางซ้าย–ขวาเพื่อดูครบ {academicStore.periods.length} คาบ</p>
	</div>

	<section class="card overflow-hidden">
		<div class="overflow-x-auto">
			<Table.Root class="w-full min-w-[640px]">
				<Table.Header>
					<Table.Row>
						<Table.Head class="sticky left-0 z-[1] w-40 bg-page whitespace-nowrap shadow-[1px_0_0_var(--color-line)] md:static md:bg-page/70 md:shadow-none">วันที่</Table.Head>
						{#each academicStore.periods as period}<Table.Head class="text-center whitespace-nowrap">{formatPeriodLabel(period.number)}</Table.Head>{/each}
					</Table.Row>
				</Table.Header>
				<Table.Body class="divide-y divide-line">
					{#each days as day (day.date)}
						<Table.Row>
							<Table.Cell class="sticky left-0 z-[1] bg-white text-body whitespace-nowrap text-ink-soft shadow-[1px_0_0_var(--color-line)] md:static md:bg-transparent md:shadow-none"
								>{formatShortThaiDate(day.date)}</Table.Cell>
							{#each academicStore.periods as period}
								{@const record = day.byPeriod.get(period.number)}
								<Table.Cell variant="plain" class="px-1 py-1.5 text-center">
									{#if record}
										<span
											class="inline-flex h-9 min-w-12 items-center justify-center rounded-md px-2 text-small font-medium {STATUS_CELL_CLASS[record.status]}"
											title="{formatSessionSubject(period.number, record.subjectCode)} · {STATUS[record.status].label}">{STATUS[record.status].shortLabel}</span
										>
									{:else}
										<span class="text-small text-ink-faint">–</span>
									{/if}
								</Table.Cell>
							{/each}
						</Table.Row>
					{:else}
						<Table.Row><Table.Cell variant="plain" colspan={academicStore.periods.length + 1} class="px-5 py-12 text-center text-body text-ink-faint">ไม่มีการเช็คชื่อในช่วงวันที่เลือก</Table.Cell></Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	</section>
	<p class="mt-2 text-small text-ink-faint">ชี้ที่ช่องเพื่อดูรหัสวิชาของคาบนั้น</p>
</div>
{/if}
