<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import type { Classroom } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { CalendarDays, CircleAlert, CircleCheck, FileUp, LoaderCircle, Trash2, X } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];

	/** 0 = all grades. */
	let gradeFilter = $state(0);
	const sortedClassrooms = $derived([...classroomStore.classrooms].sort((first, second) => first.name.localeCompare(second.name, 'th', { numeric: true })));
	const shownClassrooms = $derived(sortedClassrooms.filter((classroom) => !gradeFilter || classroom.grade === gradeFilter));
	const withTimetable = $derived(classroomStore.classrooms.filter((classroom) => classroom.timetableUpdatedAt).length);

	// a new upload changes ?v=, so the browser never shows an old timetable
	const imageUrl = (classroom: Classroom) => `/api/public/classrooms/${classroom.id}/timetable?v=${Date.parse(classroom.timetableUpdatedAt!)}`;
	const formatUpdatedAt = (iso: string) =>
		new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });

	// ----- upload -----
	let fileInput = $state<HTMLInputElement>();
	let isUploading = $state(false);
	let lastResult = $state<{ fileName: string; updated: string[]; unknownRooms: string[] } | null>(null);

	async function uploadPdf(input: HTMLInputElement) {
		const file = input.files?.[0];
		input.value = '';
		if (!file || isUploading) {
			return;
		}
		isUploading = true;
		try {
			const result = await classroomStore.importTimetables(file);
			lastResult = { fileName: file.name, updated: result.updated, unknownRooms: result.unknownRooms };
			if (result.updated.length) {
				toastStore.show(`อัปเดตตารางเรียน ${result.updated.length} ห้องแล้ว`);
			} else {
				toastStore.show('ไม่มีห้องในไฟล์นี้ที่ตรงกับห้องในระบบ', 'warning');
			}
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isUploading = false;
		}
	}

	// ----- delete -----
	let classroomToDelete = $state<Classroom | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteTimetable() {
		const classroom = classroomToDelete;
		if (!classroom) {
			return;
		}
		if (await toastStore.runAction(() => classroomStore.deleteTimetable(classroom.id), `ลบตารางเรียนห้อง ${classroom.name} แล้ว`, 'กำลังลบตารางเรียน...')) {
			isDeleteModalOpen = false;
		}
	}
</script>

<svelte:head>
	<title>ตารางเรียน · ระบบ IT บริหารสถานศึกษา</title>
</svelte:head>

<PageHeader
	title="ตารางเรียน"
	subtitle="อัปโหลด PDF ตารางเรียนรายห้องจากโปรแกรม FET — ระบบอ่านชื่อห้อง (เช่น ม.1/1) ที่หัวของแต่ละหน้า แล้วตัดตารางของหน้านั้นเป็นรูปของห้องนั้น"
>
	{#snippet actions()}
		<input bind:this={fileInput} type="file" accept="application/pdf,.pdf" class="hidden" onchange={(event) => uploadPdf(event.currentTarget)} />
		<Button disabled={isUploading} onclick={() => fileInput?.click()}>
			{#if isUploading}<LoaderCircle size={16} class="animate-spin" />กำลังอ่านตารางเรียน...{:else}<FileUp size={16} />อัปโหลด PDF ตารางเรียน{/if}
		</Button>
	{/snippet}
</PageHeader>

{#if lastResult}
	<section class="card mb-6 p-4" aria-live="polite">
		<div class="flex items-start justify-between gap-3">
			<p class="text-body font-semibold text-ink">ผลการอัปโหลด <span class="font-normal text-ink-faint">· {lastResult.fileName}</span></p>
			<Button variant="row" class="-mt-1 -mr-1 shrink-0 px-2.5" aria-label="ปิดผลการอัปโหลด" onclick={() => (lastResult = null)}><X size={15} /></Button>
		</div>
		{#if lastResult.updated.length}
			<p class="mt-2 flex items-start gap-2 text-small text-ink-soft">
				<CircleCheck size={16} class="mt-0.5 shrink-0 text-present" />
				<span>อัปเดต {lastResult.updated.length} ห้อง: {lastResult.updated.join(', ')}</span>
			</p>
		{/if}
		{#if lastResult.unknownRooms.length}
			<p class="mt-2 flex items-start gap-2 text-small text-ink-soft">
				<CircleAlert size={16} class="mt-0.5 shrink-0 text-late" />
				<span>
					ข้ามไป {lastResult.unknownRooms.length} หน้า เพราะไม่มีห้องชื่อนี้ในระบบ: {lastResult.unknownRooms.join(', ')}
					— เพิ่มห้องในหน้า<a href="/admin/rooms" class="text-brand-600 hover:underline">ห้องเรียน</a>ก่อน แล้วอัปโหลดไฟล์เดิมอีกครั้ง
				</span>
			</p>
		{/if}
		<p class="mt-2 text-caption text-ink-faint">ห้องที่ไม่อยู่ในไฟล์ใช้ตารางเรียนเดิม — จะแก้ห้องเดียวก็อัปโหลด PDF ที่มีแค่หน้าของห้องนั้นได้</p>
	</section>
{/if}

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<!-- on a phone the 7 grades sit in a 4-column grid instead of a strip to scroll sideways -->
		<ToggleGroup.Root
			type="single"
			class="tab-strip max-sm:grid max-sm:w-full max-sm:grid-cols-4 max-sm:rounded-3xl"
			aria-label="ระดับชั้น"
			value={String(gradeFilter)}
			onValueChange={(nextGrade) => (gradeFilter = Number(nextGrade))}
		>
			{#each [0, ...GRADES] as grade}
				{@const isSelected = gradeFilter === grade}
				{@const roomCount = grade ? classroomStore.classrooms.filter((classroom) => classroom.grade === grade).length : classroomStore.classrooms.length}
				<ToggleGroup.Item value={String(grade)} class="justify-center px-2.5 max-sm:px-1 lg:px-3">
					{grade ? `ม.${grade}` : 'ทั้งหมด'}<Badge variant="count" class={`max-sm:hidden ${isSelected ? 'count-active' : ''}`}>{roomCount}</Badge>
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<p class="px-1 text-small text-ink-soft">มีตารางเรียนแล้ว <span class="figure font-semibold text-ink">{withTimetable}</span> จาก {classroomStore.classrooms.length} ห้อง</p>
	</div>

	{#if !shownClassrooms.length}
		<p class="px-4 py-10 text-center text-body text-ink-faint">
			ยังไม่มีห้องเรียน — เพิ่มห้องในหน้า<a href="/admin/rooms" class="text-brand-600 hover:underline">ห้องเรียน</a>ก่อน
		</p>
	{:else}
		<ul class="grid gap-3 p-3 sm:grid-cols-2 sm:gap-4 sm:p-4 xl:grid-cols-3">
			{#each shownClassrooms as classroom (classroom.id)}
				<li class="flex flex-col overflow-hidden rounded-xl border border-line bg-white">
					<div class="flex min-h-16 items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
						<div class="min-w-0">
							<p class="text-lead font-semibold text-ink">{classroom.name}</p>
							<p class="truncate text-caption text-ink-faint">
								{classroom.timetableUpdatedAt ? `อัปเดต ${formatUpdatedAt(classroom.timetableUpdatedAt)}` : 'ยังไม่มีตารางเรียน'}
							</p>
						</div>
						{#if classroom.timetableUpdatedAt}
							<Button
								variant="row-destructive"
								class="shrink-0"
								aria-label="ลบตารางเรียนห้อง {classroom.name}"
								title="ลบตารางเรียน"
								onclick={() => {
									classroomToDelete = classroom;
									isDeleteModalOpen = true;
								}}><Trash2 size={15} /><span class="row-label">ลบ</span></Button>
						{/if}
					</div>
					{#if classroom.timetableUpdatedAt}
						<a href={imageUrl(classroom)} target="_blank" rel="noopener" class="block bg-page p-1.5 sm:p-2" title="เปิดรูปเต็ม">
							<img src={imageUrl(classroom)} alt="ตารางเรียนห้อง {classroom.name}" loading="lazy" class="aspect-[3/2] w-full rounded bg-white object-contain" />
						</a>
					{:else}
						<div class="flex aspect-[3/2] flex-col items-center justify-center gap-1.5 bg-page text-small text-ink-faint">
							<CalendarDays size={22} />ยังไม่มีตารางเรียน
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<Modal bind:open={isDeleteModalOpen} title="ลบตารางเรียนห้อง {classroomToDelete?.name ?? ''}">
	<p class="text-body text-ink-soft">
		ลบรูปตารางเรียนของห้อง {classroomToDelete?.name}? หน้ารายงานของห้องจะไม่แสดงตารางเรียนจนกว่าจะอัปโหลด PDF ใหม่ — การเช็คชื่อไม่ได้รับผลกระทบ
	</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</Button>
		<Button variant="destructive" onclick={confirmDeleteTimetable}>ลบตารางเรียน</Button>
	{/snippet}
</Modal>
