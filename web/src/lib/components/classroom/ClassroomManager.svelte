<script lang="ts">
	import * as Select from '#lib/components/ui/select/index.js';
	import type { Student } from '#lib/types.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { getFullName } from '#lib/utils/attendance.js';
	import Modal from '#lib/components/ui/Modal.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { Plus, Pencil, Trash2, Search, MapPin, UserRound, Settings2, ArrowLeft, Upload, LoaderCircle } from '@lucide/svelte';

	let { classroomId, backHref }: { classroomId: string; backHref: string } = $props();

	const classroom = $derived(classroomStore.getById(classroomId));
	const roster = $derived(studentStore.getByClassroom(classroomId));
	let searchText = $state('');
	const filteredRoster = $derived(
		roster.filter((student) => !searchText || getFullName(student).includes(searchText) || student.code.includes(searchText))
	);

	// Add / edit student
	let isStudentModalOpen = $state(false);
	let studentForm = $state<Omit<Student, 'id'> & { id?: string }>(createEmptyStudent());
	let studentAvatarInput = $state<HTMLInputElement>();
	let isUpdatingStudentAvatar = $state(false);
	const editingStudentRecord = $derived(studentForm.id ? roster.find((student) => student.id === studentForm.id) : undefined);

	async function handleStudentAvatarChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		const studentId = studentForm.id;
		if (!file || !studentId || isUpdatingStudentAvatar) {
			return;
		}
		isUpdatingStudentAvatar = true;
		try {
			await toastStore.runAction(() => studentStore.uploadAvatar(studentId, file), 'อัปโหลดรูปนักเรียนแล้ว');
		} finally {
			isUpdatingStudentAvatar = false;
			input.value = '';
		}
	}

	async function removeEditingStudentAvatar() {
		const studentId = studentForm.id;
		if (!studentId || isUpdatingStudentAvatar) {
			return;
		}
		isUpdatingStudentAvatar = true;
		try {
			await toastStore.runAction(() => studentStore.removeAvatar(studentId), 'ลบรูปนักเรียนแล้ว');
		} finally {
			isUpdatingStudentAvatar = false;
		}
	}
	function createEmptyStudent() {
		return { code: '', number: (roster?.length ?? 0) + 1, prefix: 'นาย', firstName: '', lastName: '', classroomId };
	}
	function openAddStudent() {
		studentForm = createEmptyStudent();
		isStudentModalOpen = true;
	}
	function openEditStudent(student: Student) {
		studentForm = { ...student };
		isStudentModalOpen = true;
	}
	async function saveStudent() {
		if (!studentForm.firstName || !studentForm.lastName || !studentForm.code) {
			return toastStore.show('กรุณากรอกข้อมูลให้ครบ', 'error');
		}
		const student = $state.snapshot(studentForm);
		const successMessage = student.id ? 'แก้ไขข้อมูลนักเรียนแล้ว' : 'เพิ่มนักเรียนแล้ว';
		if (await toastStore.runAction(() => studentStore.upsert(student), successMessage)) {
			isStudentModalOpen = false;
		}
	}

	// Delete student
	let studentToDelete = $state<Student | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteStudent() {
		const student = studentToDelete;
		if (student && (await toastStore.runAction(() => studentStore.delete(student.id), 'ลบนักเรียนออกจากห้องแล้ว', 'กำลังลบข้อมูลนักเรียน...'))) {
			isDeleteModalOpen = false;
		}
	}

	// Edit classroom info
	let isClassroomModalOpen = $state(false);
	let classroomForm = $state({ name: '', room: '', grade: 4 });
	function openEditClassroom() {
		if (!classroom) {
			return;
		}
		classroomForm = { name: classroom.name, room: classroom.room, grade: classroom.grade };
		isClassroomModalOpen = true;
	}
	async function saveClassroom() {
		if (!classroom) {
			return;
		}
		const updatedClassroom = { ...$state.snapshot(classroom), ...classroomForm };
		if (await toastStore.runAction(() => classroomStore.upsert(updatedClassroom, authStore.role === 'admin'), 'บันทึกข้อมูลห้องเรียนแล้ว')) {
			isClassroomModalOpen = false;
		}
	}
</script>

{#if !classroom}
	<div class="card p-10 text-center text-body text-ink-faint">ไม่พบห้องเรียน</div>
{:else}
	<a href={backHref} class="back-link"><ArrowLeft size={16} />กลับ</a>

	<div class="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
		<div class="flex items-center gap-4">
			<div class="flex size-14 items-center justify-center rounded-xl bg-brand-50 font-display text-[19px] font-semibold text-brand-700">
				{classroom.name.replace('ม.', '')}
			</div>
			<div>
				<h1 class="text-xl font-semibold text-ink">ห้อง {classroom.name}</h1>
				<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-body text-ink-faint">
					<span class="flex items-center gap-1"><MapPin size={14} />{classroom.room}</span>
					<span class="flex items-center gap-1"
						><UserRound size={14} />ครูประจำชั้น: {classroom.homeroomTeacherIds.map((teacherId) => teacherStore.getById(teacherId)?.name).join(', ') ||
							'—'}</span
					>
				</p>
			</div>
		</div>
		<div class="flex gap-2">
			<button class="btn-ghost" onclick={openEditClassroom}><Settings2 size={16} />แก้ไขข้อมูลห้อง</button>
			<button class="btn-primary" onclick={openAddStudent}><Plus size={16} />เพิ่มนักเรียน</button>
		</div>
	</div>

	<div class="card overflow-hidden">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
			<p class="px-1 text-body text-ink-faint">นักเรียนทั้งหมด <span class="text-title font-semibold">{roster.length}</span> คน</p>
			<div class="relative w-full sm:w-72">
				<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
				<input class="input py-1.5 pl-9" placeholder="ค้นหาชื่อหรือรหัส" bind:value={searchText} />
			</div>
		</div>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr>
						<th class="th w-1 whitespace-nowrap max-sm:hidden">เลขที่</th><th class="th max-sm:hidden">รหัส</th><th class="th">ชื่อ - สกุล</th
						><th class="th text-right">จัดการ</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each filteredRoster as student (student.id)}
						<tr class="group hover:bg-page/70">
							<td class="td mono text-ink-faint max-sm:hidden">{student.number}</td>
							<td class="td mono text-ink-faint max-sm:hidden">{student.code}</td>
							<td class="td">
								<div class="flex items-center gap-3">
									<UserAvatar src={avatarStore.getUrl('STUDENT', student.id, student.hasAvatar)} name={student.firstName} size="sm" />
									<span class="min-w-0">
										<span class="block font-medium text-ink">{getFullName(student)}</span>
										<!-- on phones the number and code columns fold in under the name -->
										<span class="mono block text-caption text-ink-faint sm:hidden">เลขที่ {student.number} · {student.code}</span>
									</span>
								</div>
							</td>
							<td class="td">
								<div class="flex justify-end gap-1.5">
									<button
										type="button"
										class="btn-row"
										onclick={() => openEditStudent(student)}
										aria-label="แก้ไขข้อมูล {getFullName(student)}"
									>
										<Pencil size={15} /><span class="row-label">แก้ไข</span>
									</button>
									<button
										type="button"
										class="btn-row-danger"
										onclick={() => {
											studentToDelete = student;
											isDeleteModalOpen = true;
										}}
										aria-label="ลบ {getFullName(student)}"
									>
										<Trash2 size={15} /><span class="row-label">ลบ</span>
									</button>
								</div>
							</td>
						</tr>
					{:else}
						<tr><td colspan="4" class="px-4 py-10 text-center text-body text-ink-faint">ไม่พบนักเรียน</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>

	<Modal bind:open={isStudentModalOpen} title={studentForm.id ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียน'}>
		{#if editingStudentRecord}
			<div class="mb-4 flex items-center gap-4 rounded-xl border border-line bg-page/50 p-3">
				<UserAvatar
					src={avatarStore.getUrl('STUDENT', editingStudentRecord.id, editingStudentRecord.hasAvatar)}
					name={editingStudentRecord.firstName}
					size="lg"
				/>
				<div class="min-w-0 flex-1 space-y-2">
					<p class="text-small font-medium text-ink">รูปโปรไฟล์นักเรียน</p>
					<input
						bind:this={studentAvatarInput}
						type="file"
						accept="image/*"
						class="hidden"
						onchange={handleStudentAvatarChange}
					/>
					<div class="flex flex-wrap gap-2">
						<button
							type="button"
							class="btn-row"
							disabled={isUpdatingStudentAvatar}
							onclick={() => studentAvatarInput?.click()}
						>
							{#if isUpdatingStudentAvatar}<LoaderCircle size={14} class="animate-spin" />{:else}<Upload size={14} />{/if}
							{editingStudentRecord.hasAvatar ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
						</button>
						{#if editingStudentRecord.hasAvatar}
							<button
								type="button"
								class="btn-row-danger"
								disabled={isUpdatingStudentAvatar}
								onclick={removeEditingStudentAvatar}
							>
								ลบรูป
							</button>
						{/if}
					</div>
				</div>
			</div>
		{/if}
		<div class="grid grid-cols-6 gap-4">
			<div class="col-span-3">
				<label class="label" for="student-code">รหัสนักเรียน</label><input id="student-code" class="input" bind:value={studentForm.code} placeholder="66xxx" />
			</div>
			<div class="col-span-3">
				<label class="label" for="student-number">เลขที่</label><input id="student-number" class="input" type="number" bind:value={studentForm.number} />
			</div>
			<div class="col-span-2">
				<label class="label" for="student-prefix">คำนำหน้า</label>
				<Select.Root type="single" bind:value={studentForm.prefix}>
					<Select.Trigger id="student-prefix">{studentForm.prefix}</Select.Trigger>
					<Select.Content>
						{#each ['นาย', 'นางสาว', 'เด็กชาย', 'เด็กหญิง'] as prefix}<Select.Item value={prefix} label={prefix} />{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<div class="col-span-2">
				<label class="label" for="student-first-name">ชื่อ</label><input id="student-first-name" class="input" bind:value={studentForm.firstName} />
			</div>
			<div class="col-span-2">
				<label class="label" for="student-last-name">นามสกุล</label><input id="student-last-name" class="input" bind:value={studentForm.lastName} />
			</div>
		</div>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (isStudentModalOpen = false)}>ยกเลิก</button>
			<button class="btn-primary" onclick={saveStudent}>บันทึก</button>
		{/snippet}
	</Modal>

	<Modal bind:open={isDeleteModalOpen} title="ลบนักเรียน">
		<p class="text-body text-ink-soft">
			ต้องการลบ <span class="font-medium text-ink">{studentToDelete && getFullName(studentToDelete)}</span> ออกจากห้อง {classroom.name} ใช่หรือไม่?
		</p>
		<p class="mt-2 text-small text-ink-faint">
			{authStore.role === 'admin'
				? 'ประวัติการเช็คชื่อทั้งหมดของนักเรียนคนนี้จะถูกลบด้วย ถ้าแค่ย้ายห้อง ให้แก้ไขห้องแทน'
				: 'ลบได้เฉพาะนักเรียนที่ยังไม่มีประวัติการเช็คชื่อ — ถ้ามีแล้ว ให้ย้ายห้อง หรือติดต่อผู้ดูแลระบบ'}
		</p>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
			<button class="btn-danger" onclick={confirmDeleteStudent}>ลบ</button>
		{/snippet}
	</Modal>

	<Modal bind:open={isClassroomModalOpen} title="แก้ไขข้อมูลห้องเรียน">
		<div class="grid grid-cols-2 gap-4">
			<div><label class="label" for="classroom-name">ชื่อห้อง</label><input id="classroom-name" class="input" bind:value={classroomForm.name} /></div>
			<div>
				<label class="label" for="classroom-grade">ระดับชั้น</label>
				<Select.Root type="single" value={String(classroomForm.grade)} onValueChange={(grade) => (classroomForm.grade = Number(grade))}>
					<Select.Trigger id="classroom-grade">มัธยมศึกษาปีที่ {classroomForm.grade}</Select.Trigger>
					<Select.Content>
						{#each [1, 2, 3, 4, 5, 6] as grade}<Select.Item value={String(grade)} label="มัธยมศึกษาปีที่ {grade}" />{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<div class="col-span-2">
				<label class="label" for="classroom-room">สถานที่ / ห้อง</label><input id="classroom-room" class="input" bind:value={classroomForm.room} />
			</div>
		</div>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (isClassroomModalOpen = false)}>ยกเลิก</button>
			<button class="btn-primary" onclick={saveClassroom}>บันทึก</button>
		{/snippet}
	</Modal>
{/if}
