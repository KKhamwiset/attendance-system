<script lang="ts">
	// Public: one classroom's attendance for a chosen day — every student x every period.
	import { page } from '$app/state';
	import {
		app,
		PERIODS,
		STATUS,
		STATUS_CELL_CLASS,
		TODAY_KEY,
		addDaysToDateKey,
		formatThaiDate,
		fromDateKey,
		getFullName,
		type ClassroomReport
	} from '#lib/store.svelte.js';
	import { ArrowLeft, ChevronLeft, ChevronRight, LoaderCircle, MapPin, Users } from '@lucide/svelte';

	let selectedDate = $state(TODAY_KEY);
	let report = $state<ClassroomReport | null>(null);
	let isLoading = $state(true);
	let errorMessage = $state('');

	$effect(() => {
		const classroomId = page.params.id!;
		const date = selectedDate;
		let isCurrent = true;
		isLoading = true;
		errorMessage = '';
		app
			.request<ClassroomReport>(`/public/classrooms/${classroomId}?date=${date}`)
			.then((result) => isCurrent && (report = result))
			.catch((error: Error) => isCurrent && (errorMessage = error.message))
			.finally(() => isCurrent && (isLoading = false));
		return () => (isCurrent = false);
	});

	const sessionByPeriod = $derived(new Map((report?.sessions ?? []).map((session) => [session.period, session])));
	const countPresent = (period: number) => {
		const records = sessionByPeriod.get(period)?.records;
		return records ? Object.values(records).filter((status) => status === 'present' || status === 'late').length : null;
	};
</script>

<svelte:head><title>{report ? `ห้อง ${report.classroom.name}` : 'รายงานห้องเรียน'} · รายงานการเช็คชื่อ</title></svelte:head>

<button class="mb-4 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800" onclick={() => history.back()}>
	<ArrowLeft size={16} />กลับ
</button>

{#if errorMessage && !report}
	<div class="card p-10 text-center text-[13px] text-slate-500">{errorMessage === 'ไม่พบข้อมูล' ? 'ไม่พบห้องเรียนนี้' : errorMessage}</div>
{:else if !report}
	<div class="flex items-center justify-center gap-2 py-20 text-[13px] text-slate-500"><LoaderCircle size={18} class="animate-spin" />กำลังโหลด…</div>
{:else}
	{@const classroom = report.classroom}
	<section class="mb-5 flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="text-[12px] text-slate-500">รายงานการเช็คชื่อของห้อง</p>
			<h1 class="mt-0.5 text-[26px] leading-tight font-semibold">{classroom.name}</h1>
			<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
				<span class="flex items-center gap-1"><MapPin size={14} />{classroom.room}</span>
				<span class="flex items-center gap-1"><Users size={14} />{report.students.length} คน</span>
				<span>เช็คแล้ว {report.sessions.length}/{PERIODS.length} คาบ</span>
			</p>
		</div>
		<!-- Day picker -->
		<div class="flex items-center gap-1.5">
			<button
				class="btn-ghost h-9 w-9 px-0"
				aria-label="วันก่อนหน้า"
				onclick={() => (selectedDate = addDaysToDateKey(selectedDate, -1))}><ChevronLeft size={16} /></button
			>
			<input type="date" class="input h-9 w-auto text-[13px]" aria-label="เลือกวันที่" max={TODAY_KEY} bind:value={selectedDate} />
			<button
				class="btn-ghost h-9 w-9 px-0"
				aria-label="วันถัดไป"
				disabled={selectedDate >= TODAY_KEY}
				onclick={() => (selectedDate = addDaysToDateKey(selectedDate, 1))}><ChevronRight size={16} /></button
			>
			{#if selectedDate !== TODAY_KEY}<button class="btn-ghost h-9 px-3 text-[12px]" onclick={() => (selectedDate = TODAY_KEY)}>วันนี้</button>{/if}
		</div>
	</section>

	<p class="mb-3 flex items-center gap-2 text-[14px] font-medium text-slate-700">
		{formatThaiDate(fromDateKey(selectedDate))}
		{#if isLoading}<LoaderCircle size={15} class="animate-spin text-slate-400" />{/if}
	</p>

	<section class="card overflow-hidden">
		<div class="overflow-x-auto">
			<table class="w-full min-w-[760px]">
				<thead>
					<tr>
						<th class="th w-14">เลขที่</th>
						<th class="th">ชื่อ - สกุล</th>
						{#each PERIODS as period}
							{@const session = sessionByPeriod.get(period.number)}
							<th class="th text-center align-bottom">
								<span class="block text-slate-700">คาบ {period.number}</span>
								{#if session}
									<span class="mono block font-normal text-slate-600" title="เช็คโดย {session.recordedBy ?? '—'}">{session.subjectCode}</span>
								{:else}
									<span class="block font-normal text-slate-300">ยังไม่เช็ค</span>
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each report.students as student (student.id)}
						<tr class="hover:bg-slate-50/70">
							<td class="td mono text-slate-500">{student.number}</td>
							<td class="td whitespace-nowrap">
								<a href="/report/student/{student.id}" class="font-medium text-slate-800 hover:text-brand-700 hover:underline">{getFullName(student)}</a>
							</td>
							{#each PERIODS as period}
								{@const status = sessionByPeriod.get(period.number)?.records[student.id]}
								<td class="px-1 py-1.5 text-center">
									{#if status}
										<span class="inline-flex h-7 min-w-11 items-center justify-center rounded-md px-2 text-[12px] font-medium {STATUS_CELL_CLASS[status]}"
											>{STATUS[status].shortLabel}</span
										>
									{:else}
										<span class="text-[12px] text-slate-300">–</span>
									{/if}
								</td>
							{/each}
						</tr>
					{:else}
						<tr><td colspan={PERIODS.length + 2} class="px-5 py-12 text-center text-[13px] text-slate-500">ห้องนี้ยังไม่มีนักเรียน</td></tr>
					{/each}
				</tbody>
				{#if report.students.length}
					<tfoot>
						<tr class="border-t border-line-strong bg-page/60">
							<td></td>
							<td class="td text-[12px] font-medium text-slate-600">มาเรียน (รวมมาสาย)</td>
							{#each PERIODS as period}
								{@const presentCount = countPresent(period.number)}
								<td class="td text-center text-[12px] text-slate-600">{presentCount === null ? '–' : `${presentCount}/${report.students.length}`}</td>
							{/each}
						</tr>
					</tfoot>
				{/if}
			</table>
		</div>
	</section>
	{#if report.sessions.length}
		<p class="mt-2 text-[12px] text-slate-400">
			ผู้เช็คชื่อ: {report.sessions.map((session) => `คาบ ${session.period} ${session.recordedBy ?? '—'}`).join(' · ')}
		</p>
	{/if}
{/if}
