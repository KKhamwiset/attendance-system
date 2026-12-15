<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import AiAnswer from '#lib/components/ai/AiAnswer.svelte';
	import type { DirectorOverview } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { aiStore } from '#lib/stores/ai.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { formatShortThaiDate } from '#lib/utils/date.js';
	import { RefreshCw, Sparkles, Send, LoaderCircle } from '@lucide/svelte';
	import { onMount } from 'svelte';

	let overview = $state<DirectorOverview | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	let brief = $state('');
	let isBriefLoading = $state(false);
	let question = $state('');
	let answer = $state('');
	let isAsking = $state(false);

	const SAMPLE_QUESTIONS = ['ห้องไหนน่าห่วงที่สุดวันนี้', 'สัปดาห์นี้ควรเรียกประชุมเรื่องอะไร', 'งบโครงการไหนต้องตามด่วน'];

	async function loadOverview() {
		isLoading = true;
		errorMessage = '';
		try {
			overview = await apiClient.request<DirectorOverview>('/dashboard/overview');
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isLoading = false;
		}
	}

	async function makeBrief() {
		isBriefLoading = true;
		brief = '';
		try {
			brief = await aiStore.text('/ai/brief');
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isBriefLoading = false;
		}
	}

	async function ask(event?: SubmitEvent) {
		event?.preventDefault();
		const trimmed = question.trim();
		if (!trimmed || isAsking) {
			return;
		}
		isAsking = true;
		answer = '';
		try {
			answer = await aiStore.text('/ai/ask', { question: trimmed });
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isAsking = false;
		}
	}

	const baht = (value: number) => value.toLocaleString('th-TH', { maximumFractionDigits: 0 });
	const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

	onMount(() => {
		loadOverview();
		aiStore.load();
	});
</script>

<svelte:head><title>ภาพรวมผู้บริหาร · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<PageHeader title="ภาพรวมผู้บริหาร" subtitle="ทั้ง 4 ฝ่ายในหน้าเดียว: นักเรียน ครู ความเสี่ยง และงบประมาณ ของวันนี้">
	{#snippet actions()}
		<Button variant="outline" onclick={loadOverview} disabled={isLoading}>
			<RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช
		</Button>
	{/snippet}
</PageHeader>

{#if errorMessage}
	<Alert class="mb-6">{errorMessage}</Alert>
{/if}

{#if overview}
	{@const data = overview}
	<p class="mb-4 text-small text-ink-faint">ข้อมูลวันที่ {formatShortThaiDate(data.date)}</p>

	<section class="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
		<div class="card p-4">
			<p class="text-small text-ink-faint">มาเรียนวันนี้ (ห้องที่เช็คแล้ว)</p>
			<p class="mt-1 text-display font-semibold">{data.students.rate === null ? '–' : `${data.students.rate}%`}</p>
			<p class="text-small text-ink-faint">
				เช็คแล้ว {data.students.roomsChecked}/{data.students.rooms} ห้อง · ขาด {data.students.absent} · สาย {data.students.late} · ลา {data.students.leave}
			</p>
		</div>
		<div class="card p-4">
			<p class="text-small text-ink-faint">ครูลงเวลาแล้ว</p>
			<p class="mt-1 text-display font-semibold">{data.teachers.checkedIn}/{data.teachers.total}</p>
			<p class="text-small text-ink-faint">สาย {data.teachers.late} · ลาวันนี้ {data.teachers.away.length} คน</p>
		</div>
		<a href="/admin/substitutions" class="card p-4 hover:border-line-strong">
			<p class="text-small text-ink-faint">คาบที่ต้องหาครูสอนแทน</p>
			<p class="mt-1 text-display font-semibold {data.substitutions.unassigned ? 'text-absent-ink' : ''}">
				{data.substitutions.unassigned}
			</p>
			<p class="text-small text-ink-faint">จากทั้งหมด {data.substitutions.needed} คาบวันนี้</p>
		</a>
		<a href="/at-risk" class="card p-4 hover:border-line-strong">
			<p class="text-small text-ink-faint">นักเรียนเสี่ยง มส.</p>
			<p class="mt-1 text-display font-semibold {data.atRisk.risk ? 'text-absent-ink' : ''}">{data.atRisk.risk}</p>
			<p class="text-small text-ink-faint">เฝ้าระวังอีก {data.atRisk.warning} คน{data.atRisk.termName ? ` · ${data.atRisk.termName}` : ''}</p>
		</a>
	</section>

	{#if aiStore.enabled}
		<section class="card mb-6 p-5">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-title font-semibold">ผู้ช่วย AI ของผู้บริหาร</h2>
					<p class="text-small text-ink-faint">สรุปจากตัวเลขในหน้านี้เท่านั้น ไม่ส่งชื่อนักเรียนออกไปนอกระบบ</p>
				</div>
				<Button onclick={makeBrief} disabled={isBriefLoading}>
					{#if isBriefLoading}<LoaderCircle size={15} class="animate-spin" />{:else}<Sparkles size={15} />{/if}สรุปเช้านี้ให้หน่อย
				</Button>
			</div>
			<AiAnswer text={brief} loading={isBriefLoading} label="สรุปเช้านี้" />

			<form class="mt-5 flex gap-2" onsubmit={ask}>
				<Input class="flex-1" maxlength={500} placeholder="ถามเรื่องโรงเรียนวันนี้ เช่น ห้องไหนน่าห่วงที่สุด" bind:value={question} />
				<Button type="submit" disabled={isAsking || !question.trim()}><Send size={15} />ถาม</Button>
			</form>
			<div class="mt-2 flex flex-wrap gap-2">
				{#each SAMPLE_QUESTIONS as sample (sample)}
					<button
						type="button"
						class="chip hover:border-line-strong"
						onclick={() => {
							question = sample;
							ask();
						}}>{sample}</button
					>
				{/each}
			</div>
			<AiAnswer text={answer} loading={isAsking} />
		</section>
	{:else if aiStore.loaded}
		<p class="mb-6 rounded-lg bg-page px-4 py-3 text-small text-ink-faint">
			ผู้ช่วย AI ยังไม่เปิดใช้ (ผู้ดูแลเซิร์ฟเวอร์ต้องตั้งค่า ANTHROPIC_API_KEY ก่อน) ตัวเลขด้านล่างยังใช้ได้ตามปกติ
		</p>
	{/if}

	<div class="grid gap-6 lg:grid-cols-2">
		<section class="card p-5">
			<h2 class="text-title font-semibold">ฝ่ายบริหารทั่วไป: มาเรียนรายห้อง</h2>
			<div class="mt-4 space-y-2">
				{#each data.rooms as room (room.id)}
					<div class="grid grid-cols-[5rem_1fr_3.5rem] items-center gap-3 text-small">
						<span class="truncate">{room.name}</span>
						{#if room.checked}
							<div class="flex h-2.5 overflow-hidden rounded-full bg-page">
								<span class="bg-present" style="width:{percent(room.present, room.students)}%"></span>
								<span class="bg-late" style="width:{percent(room.late, room.students)}%"></span>
								<span class="bg-leave" style="width:{percent(room.leave, room.students)}%"></span>
								<span class="bg-absent" style="width:{percent(room.absent, room.students)}%"></span>
							</div>
							<span class="text-right font-medium">{room.rate ?? '–'}%</span>
						{:else}
							<span class="text-ink-faint">ยังไม่เช็คชื่อ</span>
							<span></span>
						{/if}
					</div>
				{:else}
					<p class="text-small text-ink-faint">ยังไม่มีห้องเรียน</p>
				{/each}
			</div>
			<p class="mt-4 text-small text-ink-faint">
				สแกนหน้าเข้าโรงเรียนวันนี้ {data.students.gateCheckIns} คน · หักคะแนนความประพฤติสัปดาห์นี้ {data.behaviorDeductionsThisWeek} ครั้ง ·
				<a href="/leaves" class="underline">ใบลานักเรียนรออนุมัติ {data.pending.studentLeaves}</a>
			</p>
		</section>

		<section class="card p-5">
			<h2 class="text-title font-semibold">ฝ่ายบริหารงานบุคคล: ครูวันนี้</h2>
			{#if data.teachers.away.length}
				<ul class="mt-3 space-y-1 text-body">
					{#each data.teachers.away as teacher, index (index)}
						<li>{teacher.name} <span class="text-ink-faint">· {teacher.type}</span></li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 text-body text-ink-faint">วันนี้ไม่มีครูลา</p>
			{/if}
			<p class="mt-4 text-small text-ink-faint">
				<a href="/staff-leaves" class="underline">ใบลาครูรออนุมัติ {data.pending.staffLeaves}</a> ·
				<a href="/admin/substitutions" class="underline">จัดครูสอนแทน</a>
			</p>

			<h2 class="mt-6 text-title font-semibold">ฝ่ายบริหารวิชาการ: นักเรียนน่าห่วง 5 อันดับ</h2>
			{#if data.atRisk.top.length}
				<ul class="mt-3 space-y-1 text-body">
					{#each data.atRisk.top as student (student.studentId)}
						<li class="flex justify-between gap-3">
							<span class="truncate">{student.name} <span class="text-ink-faint">· {student.classroom}</span></span>
							<span class="shrink-0 text-absent-ink">{student.worstRate}%</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-3 text-body text-ink-faint">ไม่มีนักเรียนเสี่ยง มส. ในภาคเรียนนี้</p>
			{/if}
		</section>

		<section class="card p-5 lg:col-span-2">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h2 class="text-title font-semibold">ฝ่ายบริหารงบประมาณและแผนงาน: ปีงบ {data.budget.fiscalYear}</h2>
				<Button variant="outline" href="/admin/budget">ดูโครงการทั้งหมด</Button>
			</div>
			{#if data.budget.projects}
				<p class="mt-2 text-body">
					ใช้ไป {baht(data.budget.totalSpent)} จาก {baht(data.budget.totalBudget)} บาท ({percent(data.budget.totalSpent, data.budget.totalBudget)}%) ใน
					{data.budget.projects} โครงการ
				</p>
				{#each data.budget.alerts as project, index (index)}
					<p class="mt-2 text-small text-absent-ink">
						{project.alert === 'over' ? 'ใช้เกินงบ' : 'ใช้เงินเร็วกว่างาน'}: {project.name} (ใช้ {percent(project.spent, project.budget)}% งานเสร็จ
						{project.progress}%)
					</p>
				{/each}
			{:else}
				<p class="mt-2 text-body text-ink-faint">ยังไม่มีโครงการในปีงบนี้</p>
			{/if}
		</section>
	</div>
{:else if isLoading}
	<p class="flex items-center gap-2 text-body text-ink-faint"><LoaderCircle size={16} class="animate-spin" />กำลังโหลด...</p>
{/if}
