<script lang="ts">
	import { app, type Subject } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2 } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];
	// Start on the first grade that has rooms, so the admin lands on a list that's in use.
	let selectedGrade = $state(GRADES.find((grade) => app.classrooms.some((classroom) => classroom.grade === grade)) ?? 1);
	const gradeSubjects = $derived(app.getSubjectsForGrade(selectedGrade));
	const getRoomNamesInGrade = (grade: number) => app.classrooms.filter((classroom) => classroom.grade === grade).map((classroom) => classroom.name);

	// Add / edit subject
	let isSubjectModalOpen = $state(false);
	let subjectForm = $state<{ id?: string; code: string; name: string }>({ code: '', name: '' });
	function openAddSubject() {
		subjectForm = { code: '', name: '' };
		isSubjectModalOpen = true;
	}
	function openEditSubject(subject: Subject) {
		subjectForm = { id: subject.id, code: subject.code, name: subject.name };
		isSubjectModalOpen = true;
	}
	async function saveSubject() {
		if (!subjectForm.code.trim() || !subjectForm.name.trim()) return app.showToast('กรุณากรอกรหัสวิชาและชื่อวิชา', 'error');
		const subject = { ...subjectForm, grade: selectedGrade };
		const successMessage = subject.id ? 'บันทึกรายวิชาแล้ว' : `เพิ่มวิชาใน ม.${selectedGrade} แล้ว`;
		if (await app.runAction(() => app.upsertSubject(subject), successMessage)) isSubjectModalOpen = false;
	}

	// Delete subject
	let subjectToDelete = $state<Subject | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteSubject() {
		const subject = subjectToDelete;
		if (subject && (await app.runAction(() => app.deleteSubject(subject.id), 'ลบรายวิชาแล้ว'))) isDeleteModalOpen = false;
	}
</script>

<PageHeader title="จัดการรายวิชา" subtitle="รายวิชาของแต่ละระดับชั้น — ครูจะเห็นเป็นตัวเลือกตอนกรอกรหัสวิชาในหน้าเช็คชื่อ">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAddSubject}><Plus size={16} />เพิ่มวิชาใน ม.{selectedGrade}</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<div class="flex gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="ระดับชั้น">
			{#each GRADES as grade}
				<button
					role="tab"
					aria-selected={selectedGrade === grade}
					onclick={() => (selectedGrade = grade)}
					class="rounded-md px-3 py-1 text-[13px] {selectedGrade === grade
						? 'bg-white font-medium text-slate-900 shadow-sm'
						: 'text-slate-500 hover:text-slate-700'}"
				>
					ม.{grade}<span class="ml-1 text-[11px] text-slate-400">{app.getSubjectsForGrade(grade).length}</span>
				</button>
			{/each}
		</div>
		<p class="px-1 text-[12px] text-slate-500">ห้องในระดับนี้: {getRoomNamesInGrade(selectedGrade).join(', ') || '—'}</p>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th w-40">รหัสวิชา</th><th class="th">ชื่อวิชา</th><th class="th w-24"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each gradeSubjects as subject (subject.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td mono font-medium text-slate-800">{subject.code}</td>
						<td class="td text-slate-700">{subject.name}</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									onclick={() => openEditSubject(subject)}
									aria-label="แก้ไข"
									title="แก้ไข"><Pencil size={16} /></button
								>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบ"
									title="ลบ"
									onclick={() => {
										subjectToDelete = subject;
										isDeleteModalOpen = true;
									}}><Trash2 size={16} /></button
								>
							</div>
						</td>
					</tr>
				{:else}
					<tr><td colspan="3" class="px-4 py-10 text-center text-[13px] text-slate-500">ยังไม่มีรายวิชาของ ม.{selectedGrade}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isSubjectModalOpen} title={subjectForm.id ? 'แก้ไขรายวิชา' : `เพิ่มวิชาใน ม.${selectedGrade}`}>
	<div class="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
		<div>
			<label class="label" for="subject-code">รหัสวิชา</label><input
				id="subject-code"
				class="input mono uppercase"
				placeholder="เช่น ค21101"
				maxlength="20"
				bind:value={subjectForm.code}
			/>
		</div>
		<div>
			<label class="label" for="subject-name">ชื่อวิชา</label><input
				id="subject-name"
				class="input"
				placeholder="เช่น คณิตศาสตร์พื้นฐาน 1"
				bind:value={subjectForm.name}
			/>
		</div>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isSubjectModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={saveSubject}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบรายวิชา">
	<p class="text-[13px] text-slate-600">
		ลบ <span class="mono font-medium text-slate-900">{subjectToDelete?.code}</span>
		{subjectToDelete?.name} ออกจากรายวิชาของ ม.{selectedGrade}? การเช็คชื่อที่บันทึกด้วยรหัสนี้ไว้แล้วยังอยู่ครบ
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeleteSubject}>ลบ</button>
	{/snippet}
</Modal>
