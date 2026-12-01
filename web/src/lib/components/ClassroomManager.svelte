<script lang="ts">
	import { app, getFullName, type Student } from '#lib/store.svelte.js';
	import Modal from './Modal.svelte';
	import { Plus, Pencil, Trash2, Search, MapPin, UserRound, Settings2, ArrowLeft } from '@lucide/svelte';

	let { classroomId, backHref }: { classroomId: string; backHref: string } = $props();

	const classroom = $derived(app.getClassroom(classroomId));
	const roster = $derived(app.getStudentsInClassroom(classroomId));
	let searchText = $state('');
	const filteredRoster = $derived(
		roster.filter((student) => !searchText || getFullName(student).includes(searchText) || student.code.includes(searchText))
	);

	// Add / edit student
	let isStudentModalOpen = $state(false);
	let studentForm = $state<Omit<Student, 'id'> & { id?: string }>(createEmptyStudent());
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
		if (!studentForm.firstName || !studentForm.lastName || !studentForm.code) return app.showToast('กรุณากรอกข้อมูลให้ครบ', 'error');
		const student = $state.snapshot(studentForm);
		const successMessage = student.id ? 'แก้ไขข้อมูลนักเรียนแล้ว' : 'เพิ่มนักเรียนแล้ว';
		if (await app.runAction(() => app.upsertStudent(student), successMessage)) isStudentModalOpen = false;
	}

	// Delete student
	let studentToDelete = $state<Student | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteStudent() {
		const student = studentToDelete;
		if (student && (await app.runAction(() => app.deleteStudent(student.id), 'ลบนักเรียนออกจากห้องแล้ว'))) isDeleteModalOpen = false;
	}

	// Edit classroom info
	let isClassroomModalOpen = $state(false);
	let classroomForm = $state({ name: '', room: '', grade: 4 });
	function openEditClassroom() {
		if (!classroom) return;
		classroomForm = { name: classroom.name, room: classroom.room, grade: classroom.grade };
		isClassroomModalOpen = true;
	}
	async function saveClassroom() {
		if (!classroom) return;
		const updatedClassroom = { ...$state.snapshot(classroom), ...classroomForm };
		if (await app.runAction(() => app.upsertClassroom(updatedClassroom), 'บันทึกข้อมูลห้องเรียนแล้ว')) isClassroomModalOpen = false;
	}
</script>

{#if !classroom}
	<div class="card p-10 text-center text-[13px] text-slate-500">ไม่พบห้องเรียน</div>
{:else}
	<a href={backHref} class="mb-4 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800"><ArrowLeft size={16} />กลับ</a>

	<div class="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
		<div class="flex items-center gap-4">
			<div class="flex size-14 items-center justify-center rounded-xl bg-brand-50 font-display text-[19px] font-semibold text-brand-700">
				{classroom.name.replace('ม.', '')}
			</div>
			<div>
				<h1 class="text-xl font-semibold text-slate-900">ห้อง {classroom.name}</h1>
				<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
					<span class="flex items-center gap-1"><MapPin size={14} />{classroom.room}</span>
					<span class="flex items-center gap-1"
						><UserRound size={14} />ครูประจำชั้น: {classroom.homeroomTeacherIds.map((teacherId) => app.getTeacher(teacherId)?.name).join(', ') ||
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
			<p class="px-1 text-[13px] text-slate-500">นักเรียนทั้งหมด <span class="text-[16px] font-semibold">{roster.length}</span> คน</p>
			<div class="relative w-full sm:w-72">
				<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
				<input class="input py-1.5 pl-9" placeholder="ค้นหาชื่อหรือรหัส" bind:value={searchText} />
			</div>
		</div>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr><th class="th w-16">เลขที่</th><th class="th">รหัส</th><th class="th">ชื่อ - สกุล</th><th class="th w-28"></th></tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each filteredRoster as student (student.id)}
						<tr class="group hover:bg-slate-50/70">
							<td class="td mono text-slate-500">{student.number}</td>
							<td class="td mono text-slate-500">{student.code}</td>
							<td class="td font-medium text-slate-800">{getFullName(student)}</td>
							<td class="td">
								<div class="flex justify-end gap-1">
									<button
										class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
										onclick={() => openEditStudent(student)}
										aria-label="แก้ไข"><Pencil size={16} /></button
									>
									<button
										class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
										onclick={() => {
											studentToDelete = student;
											isDeleteModalOpen = true;
										}}
										aria-label="ลบ"><Trash2 size={16} /></button
									>
								</div>
							</td>
						</tr>
					{:else}
						<tr><td colspan="4" class="px-4 py-10 text-center text-[13px] text-slate-500">ไม่พบนักเรียน</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>

	<Modal bind:open={isStudentModalOpen} title={studentForm.id ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียน'}>
		<div class="grid grid-cols-6 gap-4">
			<div class="col-span-3">
				<label class="label" for="student-code">รหัสนักเรียน</label><input id="student-code" class="input" bind:value={studentForm.code} placeholder="66xxx" />
			</div>
			<div class="col-span-3">
				<label class="label" for="student-number">เลขที่</label><input id="student-number" class="input" type="number" bind:value={studentForm.number} />
			</div>
			<div class="col-span-2">
				<label class="label" for="student-prefix">คำนำหน้า</label>
				<select id="student-prefix" class="input" bind:value={studentForm.prefix}>
					<option>นาย</option><option>นางสาว</option><option>เด็กชาย</option><option>เด็กหญิง</option>
				</select>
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
		<p class="text-[13px] text-slate-600">
			ต้องการลบ <span class="font-medium text-slate-900">{studentToDelete && getFullName(studentToDelete)}</span> ออกจากห้อง {classroom.name} ใช่หรือไม่?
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
				<select id="classroom-grade" class="input" bind:value={classroomForm.grade}>
					{#each [1, 2, 3, 4, 5, 6] as grade}<option value={grade}>มัธยมศึกษาปีที่ {grade}</option>{/each}
				</select>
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
