<script lang="ts">
	import { app, type Classroom } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, Search, Check, Users } from '@lucide/svelte';

	/** 0 = all grades. */
	let gradeFilter = $state(0);
	let searchText = $state('');
	const filteredClassrooms = $derived(
		app.classrooms
			.filter(
				(classroom) =>
					(!gradeFilter || classroom.grade === gradeFilter) &&
					(!searchText || classroom.name.includes(searchText) || classroom.room.includes(searchText))
			)
			.sort((first, second) => first.name.localeCompare(second.name, 'th'))
	);

	// Add / edit classroom
	let isClassroomModalOpen = $state(false);
	let classroomForm = $state<Omit<Classroom, 'id'> & { id?: string }>({ name: '', grade: 4, room: '', homeroomTeacherIds: [] });
	let teacherSearch = $state('');
	const filteredTeachers = $derived(app.teachers.filter((teacher) => !teacherSearch || teacher.name.includes(teacherSearch)));

	function openAddClassroom() {
		classroomForm = { name: '', grade: 4, room: '', homeroomTeacherIds: [] };
		teacherSearch = '';
		isClassroomModalOpen = true;
	}
	function openEditClassroom(classroom: Classroom) {
		classroomForm = $state.snapshot(classroom);
		teacherSearch = '';
		isClassroomModalOpen = true;
	}
	function toggleHomeroomTeacher(teacherId: string) {
		classroomForm.homeroomTeacherIds = classroomForm.homeroomTeacherIds.includes(teacherId)
			? classroomForm.homeroomTeacherIds.filter((selectedId) => selectedId !== teacherId)
			: [...classroomForm.homeroomTeacherIds, teacherId];
	}
	async function saveClassroom() {
		if (!classroomForm.name || !classroomForm.room) return app.showToast('กรุณากรอกชื่อห้องและสถานที่', 'error');
		const classroom = $state.snapshot(classroomForm);
		const successMessage = classroom.id ? `บันทึกห้อง ${classroom.name} แล้ว` : `เพิ่มห้อง ${classroom.name} แล้ว`;
		if (await app.runAction(() => app.upsertClassroom(classroom), successMessage)) isClassroomModalOpen = false;
	}

	// Delete classroom
	let classroomToDelete = $state<Classroom | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteClassroom() {
		const classroom = classroomToDelete;
		if (classroom && (await app.runAction(() => app.deleteClassroom(classroom.id), `ลบห้อง ${classroom.name} แล้ว`))) isDeleteModalOpen = false;
	}
</script>

<PageHeader title="จัดการห้องเรียน" subtitle="เพิ่ม/ลบห้องเรียน และกำหนดครูประจำชั้นของแต่ละห้อง">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAddClassroom}><Plus size={16} />เพิ่มห้องเรียน</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<div class="flex gap-1 rounded-lg bg-slate-100 p-1">
			{#each [0, 1, 2, 3, 4, 5, 6] as grade}
				<button
					onclick={() => (gradeFilter = grade)}
					class="rounded-md px-3 py-1 text-[13px] {gradeFilter === grade
						? 'bg-white font-medium text-slate-900 shadow-sm'
						: 'text-slate-500 hover:text-slate-700'}">{grade ? `ม.${grade}` : 'ทั้งหมด'}</button
				>
			{/each}
		</div>
		<div class="relative w-full sm:w-64">
			<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
			<input class="input py-1.5 pl-9" placeholder="ค้นหาห้อง" bind:value={searchText} />
		</div>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ห้อง</th><th class="th">สถานที่</th><th class="th">ครูประจำชั้น</th><th class="th">นักเรียน</th><th class="th w-32"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each filteredClassrooms as classroom (classroom.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td font-medium text-slate-900">{classroom.name}</td>
						<td class="td text-slate-600">{classroom.room}</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each classroom.homeroomTeacherIds as teacherId}
									{@const teacher = app.getTeacher(teacherId)}
									{#if teacher}<span class="chip bg-brand-50 text-brand-700 ring-brand-200">{teacher.name}</span>{/if}
								{:else}
									<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">ยังไม่กำหนด</span>
								{/each}
							</div>
						</td>
						<td class="td tabular-nums">
							<a href="/admin/rooms/{classroom.id}" class="text-brand-600 hover:underline">{app.getStudentsInClassroom(classroom.id).length} คน</a>
						</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<a
									href="/admin/rooms/{classroom.id}"
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									title="จัดการรายชื่อนักเรียน"
									aria-label="จัดการรายชื่อนักเรียน"><Users size={16} /></a
								>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									onclick={() => openEditClassroom(classroom)}
									title="แก้ไข"><Pencil size={16} /></button
								>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									title="ลบ"
									onclick={() => {
										classroomToDelete = classroom;
										isDeleteModalOpen = true;
									}}><Trash2 size={16} /></button
								>
							</div>
						</td>
					</tr>
				{:else}
					<tr><td colspan="5" class="px-4 py-10 text-center text-[13px] text-slate-500">ไม่พบห้องเรียน</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isClassroomModalOpen} title={classroomForm.id ? `แก้ไขห้อง ${classroomForm.name}` : 'เพิ่มห้องเรียน'} size="lg">
	<div class="grid gap-4 sm:grid-cols-3">
		<div>
			<label class="label" for="classroom-name">ชื่อห้อง</label><input
				id="classroom-name"
				class="input"
				placeholder="เช่น ม.4/3"
				bind:value={classroomForm.name}
			/>
		</div>
		<div>
			<label class="label" for="classroom-grade">ระดับชั้น</label>
			<select id="classroom-grade" class="input" bind:value={classroomForm.grade}>
				{#each [1, 2, 3, 4, 5, 6] as grade}<option value={grade}>ม.{grade}</option>{/each}
			</select>
		</div>
		<div>
			<label class="label" for="classroom-room">สถานที่</label><input
				id="classroom-room"
				class="input"
				placeholder="อาคาร / ห้อง"
				bind:value={classroomForm.room}
			/>
		</div>
	</div>

	<div class="mt-5">
		<div class="mb-2 flex items-center justify-between">
			<p class="label mb-0">
				ครูประจำชั้น <span class="font-normal text-slate-400">(เลือกได้มากกว่า 1 คน · เลือกแล้ว {classroomForm.homeroomTeacherIds.length})</span>
			</p>
		</div>
		<input class="input mb-2 py-1.5" placeholder="ค้นหาครู" bind:value={teacherSearch} />
		<ul class="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
			{#each filteredTeachers as teacher (teacher.id)}
				{@const isSelected = classroomForm.homeroomTeacherIds.includes(teacher.id)}
				<li>
					<button class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50" onclick={() => toggleHomeroomTeacher(teacher.id)}>
						<span
							class="flex size-5 items-center justify-center rounded border {isSelected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}"
						>
							{#if isSelected}<Check size={14} />{/if}
						</span>
						<span class="flex-1 text-[13px] text-slate-800">{teacher.name}</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isClassroomModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={saveClassroom}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบห้องเรียน">
	<p class="text-[13px] text-slate-600">
		ต้องการลบห้อง <span class="font-medium text-slate-900">{classroomToDelete?.name}</span> ใช่หรือไม่? รายชื่อนักเรียน ({classroomToDelete
			? app.getStudentsInClassroom(classroomToDelete.id).length
			: 0} คน) และข้อมูลการเช็คชื่อของห้องนี้จะถูกลบด้วย
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeleteClassroom}>ลบห้อง</button>
	{/snippet}
</Modal>
