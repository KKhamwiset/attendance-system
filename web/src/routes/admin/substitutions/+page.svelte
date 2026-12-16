<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import type { SubstituteCandidate, SubstitutionDay, SubstitutionPeriod } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { TODAY_KEY, formatShortThaiDate } from '#lib/utils/date.js';
	import { LoaderCircle, Plus, RefreshCw, Search, Trash2, UserCheck } from '@lucide/svelte';

	const TYPE_LABELS: Record<string, string> = { SICK: 'ลาป่วย', PERSONAL: 'ลากิจ', OFFICIAL: 'ไปราชการ', OTHER: 'ลาอื่นๆ' };

	let date = $state(TODAY_KEY);
	let day = $state<SubstitutionDay | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	async function load() {
		isLoading = true;
		errorMessage = '';
		try {
			day = await apiClient.request<SubstitutionDay>(`/substitutions?date=${date}`);
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isLoading = false;
		}
	}

	$effect(() => {
		if (date) {
			load();
		}
	});

	async function assign(period: { period: number; classroomId: string; subject: string; absentTeacherId: string | null }, teacherId: string) {
		const ok = await toastStore.runAction(
			() =>
				apiClient.request('/substitutions', {
					method: 'POST',
					body: { date, period: period.period, classroomId: period.classroomId, subject: period.subject, absentTeacherId: period.absentTeacherId, substituteTeacherId: teacherId }
				}),
			'มอบหมายครูสอนแทนแล้ว'
		);
		if (ok) {
			isManualOpen = false;
			await load();
		}
		return ok;
	}

	const fromPeriod = (period: SubstitutionPeriod) => ({
		period: period.period,
		classroomId: period.classroom.id,
		subject: period.subject,
		absentTeacherId: period.absentTeacher?.id ?? null
	});

	async function unassign(substitutionId: string) {
		if (await toastStore.runAction(() => apiClient.request(`/substitutions/${substitutionId}`, { method: 'DELETE' }), 'ยกเลิกการสอนแทนแล้ว')) {
			await load();
		}
	}

	// Hand-added period (school has no timetable in the system, or an extra class)
	let isManualOpen = $state(false);
	let manual = $state({ period: 1, classroomId: '', subject: '', absentTeacherId: '' });
	let manualCandidates = $state<SubstituteCandidate[]>([]);
	let isSearching = $state(false);

	function openManual() {
		manual = { period: academicStore.periods[0]?.number ?? 1, classroomId: classroomStore.classrooms[0]?.id ?? '', subject: '', absentTeacherId: day?.teachersAway[0]?.teacherId ?? '' };
		manualCandidates = [];
		isManualOpen = true;
	}

	async function findCandidates() {
		isSearching = true;
		try {
			const query = new URLSearchParams({ date, period: String(manual.period), subject: manual.subject.trim() });
			manualCandidates = await apiClient.request<SubstituteCandidate[]>(`/substitutions/candidates?${query}`);
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isSearching = false;
		}
	}

	const unassignedCount = $derived(day?.periods.filter((period) => !period.substitution).length ?? 0);
</script>

<svelte:head><title>จัดครูสอนแทน · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<PageHeader title="จัดครูสอนแทน" subtitle="ระบบหาคาบที่ครูลาไม่อยู่ และเสนอครูที่ว่างในคาบนั้น เรียงจากสอนวิชาเดียวกันและภาระงานน้อยก่อน">
	{#snippet actions()}
		<DatePicker bind:value={date} min="2024-01-01" max="2035-12-31" label="วันที่" />
		<Button variant="outline" onclick={load} disabled={isLoading}><RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช</Button>
		<Button onclick={openManual}><Plus size={16} />เพิ่มคาบเอง</Button>
	{/snippet}
</PageHeader>

{#if errorMessage}
	<Alert class="mb-6">{errorMessage}</Alert>
{/if}

{#if day}
	<section class="card mb-6 p-5">
		<h2 class="text-title font-semibold">ครูที่ลา {formatShortThaiDate(day.date)}</h2>
		{#if day.teachersAway.length}
			<div class="mt-3 flex flex-wrap gap-2">
				{#each day.teachersAway as teacher (teacher.teacherId)}
					<Badge>{teacher.name} · {TYPE_LABELS[teacher.type]}</Badge>
				{/each}
			</div>
		{:else}
			<p class="mt-2 text-body text-ink-faint">ไม่มีครูลาที่อนุมัติแล้วในวันนี้ (<a href="/staff-leaves" class="underline">ดูใบลาครู</a>)</p>
		{/if}
		{#if !day.hasTimetable}
			<p class="mt-3 rounded-lg bg-page px-3 py-2 text-small text-ink-faint">
				ยังไม่มีตารางสอนรายคาบในระบบ ระบบจึงหาคาบที่ต้องสอนแทนให้เองไม่ได้ ใช้ปุ่ม "เพิ่มคาบเอง" แทนได้เลย
			</p>
		{/if}
	</section>

	<section class="card p-5">
		<h2 class="text-title font-semibold">
			คาบที่ต้องสอนแทน
			{#if unassignedCount}<span class="text-absent-ink">· ยังไม่มีครู {unassignedCount} คาบ</span>{/if}
		</h2>
		{#if day.periods.length}
			<ul class="mt-3 divide-y divide-line">
				{#each day.periods as period (`${period.classroom.id}-${period.period}`)}
					<li class="py-3">
						<div class="flex flex-wrap items-center justify-between gap-2">
							<p class="text-body font-medium">
								คาบ {period.period} · {period.classroom.name} · {period.subject}
								{#if period.absentTeacher}<span class="font-normal text-ink-faint">· แทน {period.absentTeacher.name}</span>{/if}
							</p>
							{#if period.substitution}
								<div class="flex items-center gap-2">
									<Badge><UserCheck size={13} />{period.substitution.teacher.name}</Badge>
									<Button variant="row-destructive" onclick={() => unassign(period.substitution!.id)}><Trash2 size={13} />ยกเลิก</Button>
								</div>
							{/if}
						</div>
						{#if !period.substitution}
							{#if period.candidates.length}
								<div class="mt-2 flex flex-wrap gap-2">
									{#each period.candidates as candidate (candidate.teacherId)}
										<Button variant="row" title={candidate.reason} onclick={() => assign(fromPeriod(period), candidate.teacherId)}>
											{candidate.name}<span class="text-ink-faint">· {candidate.reason}</span>
										</Button>
									{/each}
								</div>
							{:else}
								<p class="mt-1 text-small text-absent-ink">ไม่มีครูว่างในคาบนี้</p>
							{/if}
						{/if}
					</li>
				{/each}
			</ul>
		{:else}
			<p class="mt-2 text-body text-ink-faint">ไม่มีคาบที่ต้องสอนแทนในวันนี้</p>
		{/if}
	</section>
{:else if isLoading}
	<p class="flex items-center gap-2 text-body text-ink-faint"><LoaderCircle size={16} class="animate-spin" />กำลังโหลด...</p>
{/if}

<Modal bind:open={isManualOpen} title="เพิ่มคาบสอนแทนเอง" size="lg">
	<div class="grid gap-4 sm:grid-cols-2">
		<div>
			<Label for="manual-period">คาบ</Label>
			<select id="manual-period" class="input w-full" bind:value={manual.period}>
				{#each academicStore.periods.length ? academicStore.periods.map((period) => period.number) : [1, 2, 3, 4, 5, 6, 7, 8] as number (number)}
					<option value={number}>คาบ {number}</option>
				{/each}
			</select>
		</div>
		<div>
			<Label for="manual-room">ห้อง</Label>
			<select id="manual-room" class="input w-full" bind:value={manual.classroomId}>
				{#each classroomStore.classrooms as classroom (classroom.id)}
					<option value={classroom.id}>{classroom.name}</option>
				{/each}
			</select>
		</div>
		<div>
			<Label for="manual-subject">วิชา</Label>
			<Input id="manual-subject" maxlength={120} placeholder="เช่น ค21101 คณิตศาสตร์" bind:value={manual.subject} />
		</div>
		<div>
			<Label for="manual-absent">สอนแทนครู</Label>
			<select id="manual-absent" class="input w-full" bind:value={manual.absentTeacherId}>
				<option value="">ไม่ระบุ</option>
				{#each day?.teachersAway ?? [] as teacher (teacher.teacherId)}
					<option value={teacher.teacherId}>{teacher.name}</option>
				{/each}
			</select>
		</div>
	</div>
	<Button class="mt-4" variant="outline" onclick={findCandidates} disabled={isSearching}>
		{#if isSearching}<LoaderCircle size={15} class="animate-spin" />{:else}<Search size={15} />{/if}หาครูที่ว่าง
	</Button>
	{#if manualCandidates.length}
		<ul class="mt-3 divide-y divide-line">
			{#each manualCandidates as candidate (candidate.teacherId)}
				<li class="flex items-center justify-between gap-2 py-2">
					<span class="text-body">{candidate.name} <span class="text-small text-ink-faint">· {candidate.reason}</span></span>
					<Button
						variant="row"
						disabled={!manual.subject.trim() || !manual.classroomId}
						onclick={() =>
							assign(
								{ period: manual.period, classroomId: manual.classroomId, subject: manual.subject.trim(), absentTeacherId: manual.absentTeacherId || null },
								candidate.teacherId
							)}>เลือก</Button
					>
				</li>
			{/each}
		</ul>
		{#if !manual.subject.trim()}
			<p class="mt-2 text-small text-ink-faint">ใส่ชื่อวิชาก่อนเลือกครู</p>
		{/if}
	{/if}
</Modal>
