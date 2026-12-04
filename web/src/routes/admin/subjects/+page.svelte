<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import type { Subject } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { Plus, Pencil, Trash2 } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];
	// Start on the first grade that has rooms, so the admin lands on a list that's in use.
	let selectedGrade = $state(GRADES.find((grade) => classroomStore.classrooms.some((classroom) => classroom.grade === grade)) ?? 1);
	const gradeSubjects = $derived(academicStore.getSubjectsForGrade(selectedGrade));
	const getRoomNamesInGrade = (grade: number) => classroomStore.classrooms.filter((classroom) => classroom.grade === grade).map((classroom) => classroom.name);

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
		if (!subjectForm.code.trim() || !subjectForm.name.trim()) {
			return toastStore.show('กรุณากรอกรหัสวิชาและชื่อวิชา', 'error');
		}
		const subject = { ...subjectForm, grade: selectedGrade };
		const successMessage = subject.id ? 'บันทึกรายวิชาแล้ว' : `เพิ่มวิชาใน ม.${selectedGrade} แล้ว`;
		if (await toastStore.runAction(() => academicStore.upsertSubject(subject), successMessage)) {
			isSubjectModalOpen = false;
		}
	}

	// Delete subject
	let subjectToDelete = $state<Subject | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteSubject() {
		const subject = subjectToDelete;
		if (subject && (await toastStore.runAction(() => academicStore.deleteSubject(subject.id), 'ลบรายวิชาแล้ว', 'กำลังลบรายวิชา...'))) {
			isDeleteModalOpen = false;
		}
	}
</script>

<PageHeader title="จัดการรายวิชา" subtitle="รายวิชาของแต่ละระดับชั้น — ครูจะเห็นเป็นตัวเลือกตอนกรอกรหัสวิชาในหน้าเช็คชื่อ">
	{#snippet actions()}
		<Button onclick={openAddSubject}><Plus size={16} />เพิ่มวิชาใน ม.{selectedGrade}</Button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<ToggleGroup.Root type="single" class="tab-strip" aria-label="ระดับชั้น" value={String(selectedGrade)} onValueChange={(nextGrade) => (selectedGrade = Number(nextGrade))}>
			{#each GRADES as grade}
				{@const isSelected = selectedGrade === grade}
				<ToggleGroup.Item value={String(grade)}>
					ม.{grade}<Badge variant="count" class={isSelected ? 'count-active' : ''}>{academicStore.getSubjectsForGrade(grade).length}</Badge>
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<p class="px-1 text-small text-ink-faint">ห้องในระดับนี้: {getRoomNamesInGrade(selectedGrade).join(', ') || '—'}</p>
	</div>
	<div class="overflow-x-auto">
		<Table.Root class="w-full">
			<Table.Header>
				<Table.Row><Table.Head class="w-40">รหัสวิชา</Table.Head><Table.Head>ชื่อวิชา</Table.Head><Table.Head class="text-right">จัดการ</Table.Head></Table.Row>
			</Table.Header>
			<Table.Body class="divide-y divide-line">
				{#each gradeSubjects as subject (subject.id)}
					<Table.Row class="hover:bg-page/70">
						<Table.Cell class="mono font-medium text-ink">{subject.code}</Table.Cell>
						<Table.Cell class="text-ink-soft">{subject.name}</Table.Cell>
						<Table.Cell>
							<div class="flex justify-end gap-1.5">
								<Button
									variant="row"
									onclick={() => openEditSubject(subject)}
									aria-label="แก้ไขวิชา {subject.code}"><Pencil size={15} /><span class="row-label">แก้ไข</span></Button>
								<Button
									variant="row-destructive"
									aria-label="ลบวิชา {subject.code}"
									onclick={() => {
										subjectToDelete = subject;
										isDeleteModalOpen = true;
									}}><Trash2 size={15} /><span class="row-label">ลบ</span></Button>
							</div>
						</Table.Cell>
					</Table.Row>
				{:else}
					<Table.Row><Table.Cell variant="plain" colspan={3} class="px-4 py-10 text-center text-body text-ink-faint">ยังไม่มีรายวิชาของ ม.{selectedGrade}</Table.Cell></Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	</div>
</div>

<Modal bind:open={isSubjectModalOpen} title={subjectForm.id ? 'แก้ไขรายวิชา' : `เพิ่มวิชาใน ม.${selectedGrade}`}>
	<div class="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
		<div>
			<Label  for="subject-code">รหัสวิชา</Label><Input
				id="subject-code"
				class="mono uppercase"
				placeholder="เช่น ค21101"
				maxlength={20}
				bind:value={subjectForm.code}
			/>
		</div>
		<div>
			<Label  for="subject-name">ชื่อวิชา</Label><Input
				id="subject-name"
				placeholder="เช่น คณิตศาสตร์พื้นฐาน 1"
				bind:value={subjectForm.name}
			/>
		</div>
	</div>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isSubjectModalOpen = false)}>ยกเลิก</Button>
		<Button onclick={saveSubject}>บันทึก</Button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบรายวิชา">
	<p class="text-body text-ink-soft">
		ลบ <span class="mono font-medium text-ink">{subjectToDelete?.code}</span>
		{subjectToDelete?.name} ออกจากรายวิชาของ ม.{selectedGrade}? การเช็คชื่อที่บันทึกด้วยรหัสนี้ไว้แล้วยังอยู่ครบ
	</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</Button>
		<Button variant="destructive" onclick={confirmDeleteSubject}>ลบ</Button>
	{/snippet}
</Modal>
