<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import AiAnswer from '#lib/components/ai/AiAnswer.svelte';
	import type { MedicalCertificateReading } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { aiStore } from '#lib/stores/ai.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { formatShortThaiDate } from '#lib/utils/date.js';
	import { FileText, GraduationCap, ListChecks, LoaderCircle, Stethoscope } from '@lucide/svelte';
	import { onMount } from 'svelte';

	type Tool = 'document' | 'lesson' | 'exam' | 'medical';
	const TOOLS: { id: Tool; label: string; hint: string; icon: typeof FileText }[] = [
		{ id: 'document', label: 'สรุปหนังสือราชการ', hint: 'วางข้อความหนังสือ ได้สรุป เรื่องที่ต้องทำ กำหนดส่ง และฝ่ายที่เกี่ยวข้อง', icon: FileText },
		{ id: 'lesson', label: 'ร่างแผนการสอน', hint: 'ใส่วิชา ชั้น และหัวข้อ ได้แผนการสอนหนึ่งคาบพร้อมกิจกรรมและการวัดผล', icon: GraduationCap },
		{ id: 'exam', label: 'ออกข้อสอบ', hint: 'วางเนื้อหาที่สอน ได้ข้อสอบปรนัยพร้อมเฉลยและเหตุผล', icon: ListChecks },
		{ id: 'medical', label: 'อ่านใบรับรองแพทย์', hint: 'ถ่ายรูปใบรับรองแพทย์ ได้วันที่ไปหาหมอ ช่วงวันพัก และจำนวนวัน', icon: Stethoscope }
	];

	const isStaff = $derived(authStore.role === 'teacher' || authStore.role === 'admin');
	let tool = $state<Tool>('document');
	let isWorking = $state(false);
	let answer = $state('');

	let documentText = $state('');
	let lesson = $state({ subject: '', grade: 1, topic: '', minutes: 50 });
	let exam = $state({ content: '', count: 5 });

	let medicalInput = $state<HTMLInputElement | null>(null);
	let medical = $state<MedicalCertificateReading | null>(null);

	function pick(next: Tool) {
		tool = next;
		answer = '';
		medical = null;
	}

	async function run(path: string, body: unknown) {
		isWorking = true;
		answer = '';
		try {
			answer = await aiStore.text(path, body);
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isWorking = false;
		}
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (isWorking) {
			return;
		}
		if (tool === 'document') {
			if (documentText.trim().length < 20) {
				toastStore.show('วางข้อความหนังสืออย่างน้อย 20 ตัวอักษร', 'error');
				return;
			}
			run('/ai/document-summary', { text: documentText.trim() });
		} else if (tool === 'lesson') {
			run('/ai/lesson-plan', { subject: lesson.subject.trim(), grade: Number(lesson.grade), topic: lesson.topic.trim(), minutes: Number(lesson.minutes) || 50 });
		} else if (tool === 'exam') {
			run('/ai/exam', { content: exam.content.trim(), count: Number(exam.count) || 5 });
		}
	}

	async function readMedical(event: Event) {
		const file = (event.currentTarget as HTMLInputElement).files?.[0];
		if (!file) {
			return;
		}
		isWorking = true;
		medical = null;
		try {
			medical = await apiClient.postImage<MedicalCertificateReading>('/ai/read-medical-certificate', file, 1600);
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isWorking = false;
			if (medicalInput) {
				medicalInput.value = '';
			}
		}
	}

	const showDate = (value: string | null) => (value ? formatShortThaiDate(value) : '–');

	onMount(() => {
		aiStore.load();
	});
</script>

<svelte:head><title>ผู้ช่วย AI · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !isStaff}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader title="ผู้ช่วย AI" subtitle="เครื่องมือช่วยงานเอกสารของครูและผู้บริหาร ทุกคำตอบเป็นร่าง ต้องตรวจทานก่อนใช้จริงเสมอ" />

	{#if aiStore.loaded && !aiStore.enabled}
		<p class="rounded-lg bg-page px-4 py-3 text-body text-ink-faint">ผู้ช่วย AI ยังไม่เปิดใช้ ผู้ดูแลเซิร์ฟเวอร์ต้องตั้งค่า ANTHROPIC_API_KEY ก่อน</p>
	{:else}
		<div class="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
			{#each TOOLS as item (item.id)}
				<button
					type="button"
					class="card p-4 text-left transition-colors {tool === item.id ? 'border-ink' : 'hover:border-line-strong'}"
					onclick={() => pick(item.id)}
				>
					<item.icon size={18} />
					<p class="mt-2 text-body font-medium">{item.label}</p>
					<p class="mt-1 text-small text-ink-faint">{item.hint}</p>
				</button>
			{/each}
		</div>

		<section class="card p-5">
			{#if tool === 'medical'}
				<p class="text-body">ถ่ายรูปหรือเลือกรูปใบรับรองแพทย์ ระบบไม่เก็บรูปไว้ ใช้อ่านแล้วทิ้ง</p>
				<input bind:this={medicalInput} type="file" accept="image/*" class="hidden" onchange={readMedical} />
				<Button class="mt-3" onclick={() => medicalInput?.click()} disabled={isWorking}>
					{#if isWorking}<LoaderCircle size={15} class="animate-spin" />{:else}<Stethoscope size={15} />{/if}เลือกรูปใบรับรองแพทย์
				</Button>
				{#if medical}
					<dl class="mt-4 grid gap-2 rounded-xl border border-line bg-page p-4 text-body sm:grid-cols-2">
						<div><dt class="text-small text-ink-faint">ชื่อผู้ป่วย</dt><dd>{medical.patientName ?? '–'}</dd></div>
						<div><dt class="text-small text-ink-faint">วันที่ตรวจ</dt><dd>{showDate(medical.visitDate)}</dd></div>
						<div><dt class="text-small text-ink-faint">อาการ / การวินิจฉัย</dt><dd>{medical.diagnosis ?? '–'}</dd></div>
						<div>
							<dt class="text-small text-ink-faint">ให้พัก</dt>
							<dd>{showDate(medical.restFrom)} – {showDate(medical.restTo)}{medical.restDays ? ` (${medical.restDays} วัน)` : ''}</dd>
						</div>
					</dl>
					{#if medical.unreadable?.length}
						<p class="mt-2 text-small text-absent-ink">อ่านไม่ออก: {medical.unreadable.join(', ')}</p>
					{/if}
				{/if}
			{:else}
				<form class="space-y-4" onsubmit={submit}>
					{#if tool === 'document'}
						<div>
							<Label for="doc-text">ข้อความหนังสือราชการ</Label>
							<textarea id="doc-text" rows="8" maxlength="20000" class="input min-h-[180px] w-full resize-y py-2" bind:value={documentText}></textarea>
						</div>
					{:else if tool === 'lesson'}
						<div class="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
							<div>
								<Label for="lesson-subject">วิชา</Label>
								<Input id="lesson-subject" maxlength={120} required placeholder="เช่น วิทยาศาสตร์" bind:value={lesson.subject} />
							</div>
							<div>
								<Label for="lesson-grade">ชั้น</Label>
								<select id="lesson-grade" class="input w-full" bind:value={lesson.grade}>
									{#each [1, 2, 3, 4, 5, 6] as grade (grade)}
										<option value={grade}>ม.{grade}</option>
									{/each}
								</select>
							</div>
							<div>
								<Label for="lesson-minutes">นาที</Label>
								<Input id="lesson-minutes" type="number" min="20" max="180" bind:value={lesson.minutes} />
							</div>
						</div>
						<div>
							<Label for="lesson-topic">หัวข้อ</Label>
							<Input id="lesson-topic" maxlength={300} required placeholder="เช่น ระบบสุริยะ" bind:value={lesson.topic} />
						</div>
					{:else if tool === 'exam'}
						<div>
							<Label for="exam-content">เนื้อหาที่สอน</Label>
							<textarea id="exam-content" rows="6" maxlength="4000" required class="input min-h-[140px] w-full resize-y py-2" bind:value={exam.content}></textarea>
						</div>
						<div class="max-w-40">
							<Label for="exam-count">จำนวนข้อ</Label>
							<Input id="exam-count" type="number" min="1" max="20" bind:value={exam.count} />
						</div>
					{/if}
					<Button type="submit" disabled={isWorking}>
						{#if isWorking}<LoaderCircle size={15} class="animate-spin" />{/if}ให้ AI ช่วยร่าง
					</Button>
				</form>
				<AiAnswer text={answer} loading={isWorking} />
			{/if}
		</section>
	{/if}
{/if}
