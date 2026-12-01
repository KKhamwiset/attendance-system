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
		<div class="tab-strip" role="tablist" aria-label="ระดับชั้น">
			{#each [0, 1, 2, 3, 4, 5, 6] as grade}
				{@const isSelected = gradeFilter === grade}
				{@const roomCount = grade ? app.classrooms.filter((classroom) => classroom.grade === grade).length : app.classrooms.length}
				<button role="tab" aria-selected={isSelected} onclick={() => (gradeFilter = grade)} class="tab px-2.5 lg:px-3 {isSelected ? 'tab-active' : ''}">
					{grade ? `ม.${grade}` : 'ทั้งหมด'}<span class="count {isSelected ? 'count-active' : ''}">{roomCount}</span>
				</button>
			{/each}
		</div>
		<div class="relative w-full sm:w-56">
			<Search size={18} class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
			<input class="input pl-10" placeholder="ค้นหาห้อง" bind:value={searchText} />
		</div>
	</div>
	<!-- Mobile stacked rows: keep student count and actions immediately visible without horizontal scrolling -->
	<ul class="divide-y divide-line sm:hidden">
		{#each filteredClassrooms as classroom (classroom.id)}
			<li class="px-4 py-3.5">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<p class="text-[17px] font-semibold text-ink">{classroom.name}</p>
						<p class="mt-0.5 text-[14px] text-ink-soft">{classroom.room}</p>
					</div>
					<div class="flex shrink-0 items-center gap-0.5">
						<a
							href="/admin/rooms/{classroom.id}"
							class="flex size-11 items-center justify-center rounded-lg text-ink-faint hover:bg-page hover:text-ink-soft"
							title="จัดการรายชื่อนักเรียน"
							aria-label="จัดการรายชื่อนักเรียนห้อง {classroom.name}"><Users size={19} /></a
						>
						<button
							class="flex size-11 items-center justify-center rounded-lg text-ink-faint hover:bg-page hover:text-ink-soft"
							onclick={() => openEditClassroom(classroom)}
							title="แก้ไข"
							aria-label="แก้ไขห้อง {classroom.name}"><Pencil size={19} /></button
						>
						<button
							class="flex size-11 items-center justify-center rounded-lg text-ink-faint hover:bg-rose-50 hover:text-rose-600"
							title="ลบ"
							aria-label="ลบห้อง {classroom.name}"
							onclick={() => {
								classroomToDelete = classroom;
								isDeleteModalOpen = true;
							}}><Trash2 size={19} /></button
						>
					</div>
				</div>
				<div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
					<div class="flex flex-wrap gap-1.5">
						{#each classroom.homeroomTeacherIds as teacherId}
							{@const teacher = app.getTeacher(teacherId)}
							{#if teacher}<span class="chip bg-brand-50 text-brand-700 ring-brand-200">{teacher.name}</span>{/if}
						{:else}
							<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">ยังไม่กำหนด</span>
						{/each}
					</div>
					<a href="/admin/rooms/{classroom.id}" class="text-[14px] font-medium whitespace-nowrap text-brand-600 tabular-nums hover:underline">
						{app.getStudentsInClassroom(classroom.id).length} คน
					</a>
				</div>
			</li>
		{:else}
			<li class="px-4 py-10 text-center text-[15px] text-ink-faint">ไม่พบห้องเรียน</li>
		{/each}
	</ul>
	<!-- Desktop/tablet table -->
	<div class="hidden overflow-x-auto sm:block">
		<table class="w-full">
			<thead>
				<tr><th class="th whitespace-nowrap">ห้อง</th><th class="th whitespace-nowrap">สถานที่</th><th class="th">ครูประจำชั้น</th><th class="th whitespace-nowrap">นักเรียน</th><th class="th w-32"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each filteredClassrooms as classroom (classroom.id)}
					<tr class="hover:bg-page/70">
						<td class="td whitespace-nowrap font-medium text-ink">{classroom.name}</td>
						<td class="td whitespace-nowrap text-ink-soft">{classroom.room}</td>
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
						<td class="td whitespace-nowrap tabular-nums">
							<a href="/admin/rooms/{classroom.id}" class="text-brand-600 hover:underline">{app.getStudentsInClassroom(classroom.id).length} คน</a>
						</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<a
									href="/admin/rooms/{classroom.id}"
									class="rounded-lg p-2.5 text-ink-faint hover:bg-page hover:text-ink-soft"
									title="จัดการรายชื่อนักเรียน"
									aria-label="จัดการรายชื่อนักเรียนห้อง {classroom.name}"><Users size={19} /></a
								>
								<button
									class="rounded-lg p-2.5 text-ink-faint hover:bg-page hover:text-ink-soft"
									onclick={() => openEditClassroom(classroom)}
									title="แก้ไข"
									aria-label="แก้ไขห้อง {classroom.name}"><Pencil size={19} /></button
								>
								<button
									class="rounded-lg p-2.5 text-ink-faint hover:bg-rose-50 hover:text-rose-600"
									title="ลบ"
									aria-label="ลบห้อง {classroom.name}"
									onclick={() => {
										classroomToDelete = classroom;
										isDeleteModalOpen = true;
									}}><Trash2 size={19} /></button
								>
							</div>
						</td>
					</tr>
				{:else}
					<tr><td colspan="5" class="px-4 py-10 text-center text-[15px] text-ink-faint">ไม่พบห้องเรียน</td></tr>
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
				ครูประจำชั้น <span class="font-normal text-ink-faint">(เลือกได้มากกว่า 1 คน · เลือกแล้ว {classroomForm.homeroomTeacherIds.length})</span>
			</p>
		</div>
		<input class="input mb-2 py-1.5" placeholder="ค้นหาครู" bind:value={teacherSearch} />
		<ul class="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
			{#each filteredTeachers as teacher (teacher.id)}
				{@const isSelected = classroomForm.homeroomTeacherIds.includes(teacher.id)}
				<li>
					<button class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-page" onclick={() => toggleHomeroomTeacher(teacher.id)}>
						<span
							class="flex size-5 items-center justify-center rounded border {isSelected ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong'}"
						>
							{#if isSelected}<Check size={14} />{/if}
						</span>
						<span class="flex-1 text-[15px] text-ink">{teacher.name}</span>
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
	<p class="text-[15px] text-ink-soft">
		ต้องการลบห้อง <span class="font-medium text-ink">{classroomToDelete?.name}</span> ใช่หรือไม่? รายชื่อนักเรียน ({classroomToDelete
			? app.getStudentsInClassroom(classroomToDelete.id).length
			: 0} คน) และข้อมูลการเช็คชื่อของห้องนี้จะถูกลบด้วย
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeleteClassroom}>ลบห้อง</button>
	{/snippet}
</Modal>
