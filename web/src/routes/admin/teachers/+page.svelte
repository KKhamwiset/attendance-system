<script lang="ts">
	import type { Teacher } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { PIN_LENGTH } from '#lib/utils/attendance.js';
	import { TEACHER_NAME_PREFIXES, joinTeacherName, splitTeacherName } from '#lib/utils/teacher-name.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { Plus, Pencil, Trash2, KeyRound, Upload, LoaderCircle, Check, CircleAlert, Lock, Search } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];
	type TeacherGradeFilter = 'all' | 'none' | number;
	let gradeFilter = $state<TeacherGradeFilter>('all');
	let searchText = $state('');

	// numeric so ม.1/2 comes before ม.1/10
	const compareRoomNames = (first: string, second: string) => first.localeCompare(second, 'th', { numeric: true });
	const getHomeroomsOf = (teacherId: string) =>
		classroomStore.classrooms
			.filter((classroom) => classroom.homeroomTeacherIds.includes(teacherId))
			.sort((first, second) => compareRoomNames(first.name, second.name));
	// by first homeroom (ม.1/1, ม.1/2, …); teachers with no homeroom go last; ties by name
	const sortedTeachers = $derived.by(() => {
		const firstRoomByTeacher = new Map(
			teacherStore.teachers.map((teacher) => [teacher.id, getHomeroomsOf(teacher.id)[0]?.name])
		);
		return [...teacherStore.teachers].sort((first, second) => {
			const firstRoom = firstRoomByTeacher.get(first.id);
			const secondRoom = firstRoomByTeacher.get(second.id);
			const byRoom = firstRoom && secondRoom ? compareRoomNames(firstRoom, secondRoom) : Number(!firstRoom) - Number(!secondRoom);
			return byRoom || first.name.localeCompare(second.name, 'th');
		});
	});
	const matchesGradeFilter = (teacher: Teacher, filter: TeacherGradeFilter) => {
		if (filter === 'all') {
			return true;
		}
		const rooms = getHomeroomsOf(teacher.id);
		if (filter === 'none') {
			return rooms.length === 0;
		}
		return rooms.some((classroom) => classroom.grade === filter);
	};
	const filteredTeachers = $derived.by(() => {
		const query = searchText.trim().toLowerCase();
		return sortedTeachers.filter((teacher) => {
			if (!matchesGradeFilter(teacher, gradeFilter)) {
				return false;
			}
			if (!query) {
				return true;
			}
			const roomText = getHomeroomsOf(teacher.id)
				.map((classroom) => classroom.name)
				.join(' ')
				.toLowerCase();
			return teacher.name.toLowerCase().includes(query) || roomText.includes(query);
		});
	});
	const teacherGroups = $derived.by(() => {
		if (gradeFilter !== 'all') {
			const label = gradeFilter === 'none' ? 'ยังไม่ได้เป็นครูประจำชั้น' : `ม.${gradeFilter}`;
			return filteredTeachers.length ? [{ key: String(gradeFilter), label, teachers: filteredTeachers }] : [];
		}
		const byGrade = new Map<string, { key: string; label: string; teachers: Teacher[] }>();
		for (const teacher of filteredTeachers) {
			const primaryGrade = getHomeroomsOf(teacher.id)[0]?.grade ?? null;
			const key = primaryGrade === null ? 'none' : String(primaryGrade);
			if (!byGrade.has(key)) {
				byGrade.set(key, {
					key,
					label: primaryGrade === null ? 'ยังไม่ได้เป็นครูประจำชั้น' : `ม.${primaryGrade}`,
					teachers: []
				});
			}
			byGrade.get(key)!.teachers.push(teacher);
		}
		return [...byGrade.values()];
	});
	const countForFilter = (filter: TeacherGradeFilter) => sortedTeachers.filter((teacher) => matchesGradeFilter(teacher, filter)).length;
	const hasUnassignedTeachers = $derived(countForFilter('none') > 0);
	const keepDigitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, PIN_LENGTH);
	const isValidPin = (pin: string) => pin.length === PIN_LENGTH;

	// ----- add / edit -----
	let isTeacherModalOpen = $state(false);
	let teacherForm = $state<{ id?: string; prefix: string; firstName: string; lastName: string; pin: string }>({
		prefix: '',
		firstName: '',
		lastName: '',
		pin: ''
	});
	const formName = $derived(joinTeacherName(teacherForm));
	let selectedHomeroomIds = $state<string[]>([]);
	let selectedSubjectIds = $state<string[]>([]);
	// the subject picker shows one grade at a time
	let subjectGrade = $state(1);
	const subjectsOfGrade = $derived(
		academicStore.subjects
			.filter((subject) => subject.grade === subjectGrade)
			.sort((first, second) => first.code.localeCompare(second.code, 'th', { numeric: true }))
	);
	const selectedSubjects = $derived(academicStore.subjects.filter((subject) => selectedSubjectIds.includes(subject.id)));
	let avatarFileInput = $state<HTMLInputElement>();
	let isUpdatingAvatar = $state(false);
	const editingTeacherRecord = $derived(teacherForm.id ? teacherStore.getById(teacherForm.id) : undefined);

	async function handleTeacherAvatarChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		const teacherId = teacherForm.id;
		if (!file || !teacherId || isUpdatingAvatar) {
			return;
		}
		isUpdatingAvatar = true;
		try {
			await toastStore.runAction(() => teacherStore.uploadAvatar(teacherId, file), 'อัปโหลดรูปโปรไฟล์ครูแล้ว');
		} finally {
			isUpdatingAvatar = false;
			input.value = '';
		}
	}

	async function removeEditingTeacherAvatar() {
		const teacherId = teacherForm.id;
		if (!teacherId || isUpdatingAvatar) {
			return;
		}
		isUpdatingAvatar = true;
		try {
			await toastStore.runAction(() => teacherStore.removeAvatar(teacherId), 'ลบรูปโปรไฟล์ครูแล้ว');
		} finally {
			isUpdatingAvatar = false;
		}
	}

	function openAddTeacher() {
		teacherForm = { prefix: '', firstName: '', lastName: '', pin: '' };
		selectedHomeroomIds = [];
		selectedSubjectIds = [];
		subjectGrade = 1;
		isTeacherModalOpen = true;
	}
	function openEditTeacher(teacher: Teacher) {
		teacherForm = { id: teacher.id, ...splitTeacherName(teacher.name), pin: '' };
		const homerooms = getHomeroomsOf(teacher.id);
		selectedHomeroomIds = homerooms.map((classroom) => classroom.id);
		selectedSubjectIds = teacher.subjectIds ?? [];
		subjectGrade = academicStore.subjects.find((subject) => selectedSubjectIds.includes(subject.id))?.grade ?? homerooms[0]?.grade ?? 1;
		isTeacherModalOpen = true;
	}
	function toggleSubject(subjectId: string, isSelected: boolean) {
		selectedSubjectIds = isSelected ? selectedSubjectIds.filter((selectedId) => selectedId !== subjectId) : [...selectedSubjectIds, subjectId];
	}
	function toggleHomeroom(classroomId: string, isSelected: boolean) {
		selectedHomeroomIds = isSelected ? selectedHomeroomIds.filter((selectedId) => selectedId !== classroomId) : [...selectedHomeroomIds, classroomId];
	}
	async function saveTeacher() {
		if (!teacherForm.prefix.trim()) {
			return toastStore.show('กรุณากรอกคำนำหน้า เช่น นาย นาง นางสาว', 'error');
		}
		if (!teacherForm.firstName.trim()) {
			return toastStore.show('กรุณากรอกชื่อ', 'error');
		}
		if (!teacherForm.lastName.trim()) {
			return toastStore.show('กรุณากรอกนามสกุล', 'error');
		}
		if (!teacherForm.id && !isValidPin(teacherForm.pin)) {
			return toastStore.show(`กรุณาตั้ง PIN เป็นตัวเลข ${PIN_LENGTH} หลัก`, 'error');
		}
		const teacher = { id: teacherForm.id, name: formName, pin: teacherForm.pin };
		const homeroomIds = $state.snapshot(selectedHomeroomIds);
		const subjectIds = $state.snapshot(selectedSubjectIds);
		const successMessage = teacher.id ? 'บันทึกข้อมูลครูแล้ว' : `เพิ่มครู${teacher.name}แล้ว`;
		if (await toastStore.runAction(() => teacherStore.upsert(teacher, homeroomIds, subjectIds), successMessage)) {
			isTeacherModalOpen = false;
		}
	}

	// ----- set PIN -----
	let teacherForPin = $state<Teacher | null>(null);
	let isPinModalOpen = $state(false);
	let newPin = $state('');
	function openSetPin(teacher: Teacher) {
		teacherForPin = teacher;
		newPin = '';
		isPinModalOpen = true;
	}
	async function saveNewPin() {
		const teacher = teacherForPin;
		if (!teacher) {
			return;
		}
		if (!isValidPin(newPin)) {
			return toastStore.show(`PIN ต้องเป็นตัวเลข ${PIN_LENGTH} หลัก`, 'error');
		}
		if (await toastStore.runAction(() => teacherStore.setPin(teacher.id, newPin), `ตั้ง PIN ของครู${teacher.name}แล้ว`)) {
			isPinModalOpen = false;
			newPin = '';
		}
	}

	// ----- delete -----
	let teacherToDelete = $state<Teacher | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteTeacher() {
		const teacher = teacherToDelete;
		if (teacher && (await toastStore.runAction(() => teacherStore.delete(teacher.id), 'ลบครูแล้ว', 'กำลังลบข้อมูลครู...'))) {
			isDeleteModalOpen = false;
		}
	}
</script>

<PageHeader title="จัดการครู" subtitle="ครูเข้าสู่ระบบด้วยการเลือกชื่อ + PIN {PIN_LENGTH} หลักที่แอดมินตั้งให้ · ตั้ง PIN ใหม่เมื่อครูลืม หรือทำเครื่องหาย">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAddTeacher}><Plus size={16} />เพิ่มครู</button>
	{/snippet}
</PageHeader>

{#snippet pinStatus(teacher: Teacher)}
	{#if !teacher.hasPin}
		<span class="chip">
			<CircleAlert size={13} class="shrink-0 text-late" />ยังไม่มี PIN
		</span>
	{:else if teacher.locked}
		<span class="chip-danger">
			<Lock size={13} class="shrink-0 text-absent" />ถูกล็อก (ใส่ PIN ผิด)
		</span>
	{:else}
		<span class="chip text-ink-soft">
			<Check size={13} class="shrink-0 text-present" />ตั้งแล้ว
		</span>
	{/if}
{/snippet}
{#snippet homerooms(teacherId: string)}
	<div class="flex flex-wrap gap-1.5">
		{#each getHomeroomsOf(teacherId) as classroom}<span class="chip">{classroom.name}</span
			>{:else}<span class="text-small text-ink-faint max-sm:hidden">—</span>{/each}
	</div>
{/snippet}

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<div class="tab-strip" role="group" aria-label="ระดับชั้น">
			<button
				type="button"
				aria-pressed={gradeFilter === 'all'}
				onclick={() => (gradeFilter = 'all')}
				class="tab px-2.5 lg:px-3 {gradeFilter === 'all' ? 'tab-active' : ''}"
			>
				ทั้งหมด<span class="count {gradeFilter === 'all' ? 'count-active' : ''}">{sortedTeachers.length}</span>
			</button>
			{#each GRADES as grade (grade)}
				{@const isSelected = gradeFilter === grade}
				{@const teacherCount = countForFilter(grade)}
				<button
					type="button"
					aria-pressed={isSelected}
					onclick={() => (gradeFilter = grade)}
					class="tab px-2.5 lg:px-3 {isSelected ? 'tab-active' : ''}"
				>
					ม.{grade}<span class="count {isSelected ? 'count-active' : ''}">{teacherCount}</span>
				</button>
			{/each}
			{#if hasUnassignedTeachers}
				{@const isSelected = gradeFilter === 'none'}
				<button
					type="button"
					aria-pressed={isSelected}
					onclick={() => (gradeFilter = 'none')}
					class="tab px-2.5 lg:px-3 {isSelected ? 'tab-active' : ''}"
				>
					ไม่ประจำชั้น<span class="count {isSelected ? 'count-active' : ''}">{countForFilter('none')}</span>
				</button>
			{/if}
		</div>
		<div class="relative w-full sm:w-56">
			<Search size={18} class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
			<input class="input pl-10" placeholder="ค้นหาครูหรือห้อง" bind:value={searchText} />
		</div>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ครู</th><th class="th max-sm:hidden">PIN</th><th class="th max-sm:hidden">ครูประจำชั้น</th><th class="th text-right">จัดการ</th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each teacherGroups as group (group.key)}
					<tr class="bg-page/70">
						<td colspan="4" class="px-4 py-1.5 text-small font-semibold text-ink-soft">
							{group.label}<span class="ml-1.5 font-normal text-ink-faint">· {group.teachers.length} คน</span>
						</td>
					</tr>
					{#each group.teachers as teacher (teacher.id)}
						<tr class="hover:bg-page/70">
							<td class="td">
								<div class="flex items-center gap-3">
									<UserAvatar src={avatarStore.getUrl('TEACHER', teacher.id, teacher.hasAvatar)} name={teacher.name} size="sm" />
									<div class="min-w-0">
										<span class="font-medium text-ink">{teacher.name}</span>
										{#if teacher.subjectIds?.length}
											<p class="mt-0.5 text-small text-ink-faint">
												สอน {academicStore.subjects
													.filter((subject) => teacher.subjectIds!.includes(subject.id))
													.map((subject) => subject.code)
													.join(', ')}
											</p>
										{/if}
										<!-- on phones the PIN and homeroom columns fold in under the name -->
										<div class="mt-1 flex flex-wrap items-center gap-1.5 sm:hidden">{@render pinStatus(teacher)}{@render homerooms(teacher.id)}</div>
									</div>
								</div>
							</td>
							<td class="td max-sm:hidden">{@render pinStatus(teacher)}</td>
							<td class="td max-sm:hidden">{@render homerooms(teacher.id)}</td>
							<td class="td">
								<div class="flex justify-end gap-1.5">
									<button
										type="button"
										class="btn-row"
										onclick={() => openSetPin(teacher)}
										aria-label="ตั้ง PIN ของครู {teacher.name}"
									>
										<KeyRound size={15} /><span class="row-label">ตั้ง PIN</span>
									</button>
									<button
										type="button"
										class="btn-row"
										onclick={() => openEditTeacher(teacher)}
										aria-label="แก้ไขข้อมูลครู {teacher.name}"
									>
										<Pencil size={15} /><span class="row-label">แก้ไข</span>
									</button>
									<button
										type="button"
										class="btn-row-danger"
										aria-label="ลบครู {teacher.name}"
										onclick={() => {
											teacherToDelete = teacher;
											isDeleteModalOpen = true;
										}}
									>
										<Trash2 size={15} /><span class="row-label">ลบ</span>
									</button>
								</div>
							</td>
						</tr>
					{/each}
				{:else}
					<tr><td colspan="4" class="px-4 py-10 text-center text-body text-ink-faint">ไม่พบครู</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isTeacherModalOpen} title={teacherForm.id ? 'แก้ไขข้อมูลครู' : 'เพิ่มครู'}>
	<div class="grid gap-4">
		{#if editingTeacherRecord}
			<div class="flex items-center gap-4 rounded-xl border border-line bg-page/50 p-3">
				<UserAvatar
					src={avatarStore.getUrl('TEACHER', editingTeacherRecord.id, editingTeacherRecord.hasAvatar)}
					name={editingTeacherRecord.name}
					size="lg"
				/>
				<div class="min-w-0 flex-1 space-y-2">
					<p class="text-small font-medium text-ink">รูปโปรไฟล์ครู</p>
					<input
						bind:this={avatarFileInput}
						type="file"
						accept="image/*"
						class="hidden"
						onchange={handleTeacherAvatarChange}
					/>
					<div class="flex flex-wrap gap-2">
						<button type="button" class="btn-row" disabled={isUpdatingAvatar} onclick={() => avatarFileInput?.click()}>
							{#if isUpdatingAvatar}<LoaderCircle size={14} class="animate-spin" />{:else}<Upload size={14} />{/if}
							{editingTeacherRecord.hasAvatar ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
						</button>
						{#if editingTeacherRecord.hasAvatar}
							<button type="button" class="btn-row-danger" disabled={isUpdatingAvatar} onclick={removeEditingTeacherAvatar}>ลบรูป</button>
						{/if}
					</div>
				</div>
			</div>
		{/if}
		<div>
			<div class="grid gap-3 sm:grid-cols-[8.5rem_1fr_1fr]">
				<div>
					<label class="label" for="teacher-prefix">คำนำหน้า</label>
					<input id="teacher-prefix" class="input" list="teacher-prefixes" autocomplete="off" placeholder="นาย" bind:value={teacherForm.prefix} />
				</div>
				<div>
					<label class="label" for="teacher-first-name">ชื่อ</label>
					<input id="teacher-first-name" class="input" autocomplete="off" bind:value={teacherForm.firstName} />
				</div>
				<div>
					<label class="label" for="teacher-last-name">นามสกุล</label>
					<input id="teacher-last-name" class="input" autocomplete="off" bind:value={teacherForm.lastName} />
				</div>
			</div>
			<datalist id="teacher-prefixes">
				{#each TEACHER_NAME_PREFIXES as prefix}<option value={prefix}></option>{/each}
			</datalist>
			<p class="mt-1.5 text-small text-ink-faint">
				แสดงในหน้าเข้าสู่ระบบว่า <span class="font-medium text-ink">{formName || '—'}</span>
			</p>
		</div>
		{#if !teacherForm.id}
			<div>
				<label class="label" for="teacher-pin">PIN (ตัวเลข {PIN_LENGTH} หลัก)</label>
				<input
					id="teacher-pin"
					class="input mono w-32 text-center tracking-[0.3em]"
					inputmode="numeric"
					autocomplete="off"
					maxlength={PIN_LENGTH}
					bind:value={teacherForm.pin}
					oninput={() => (teacherForm.pin = keepDigitsOnly(teacherForm.pin))}
				/>
			</div>
		{/if}
		<div>
			<p class="label" id="homeroom-label">ครูประจำชั้นห้อง <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></p>
			<div class="flex flex-wrap gap-2" role="group" aria-labelledby="homeroom-label">
				{#each classroomStore.classrooms as classroom}
					{@const isSelected = selectedHomeroomIds.includes(classroom.id)}
					<button
						type="button"
						aria-pressed={isSelected}
						onclick={() => toggleHomeroom(classroom.id, isSelected)}
						class="min-h-10 rounded-md border px-3 py-1.5 text-body max-lg:min-h-11 {isSelected
							? 'border-brand-600 bg-brand-600 text-white'
							: 'border-line text-ink-soft hover:bg-page'}">{classroom.name}</button
					>
				{/each}
			</div>
		</div>
		<div>
			<p class="label" id="subject-label">วิชาที่สอน <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></p>
			<div class="tab-strip mb-2.5 max-sm:grid max-sm:w-full max-sm:grid-cols-3 max-sm:rounded-3xl" role="group" aria-label="ระดับชั้นของรายวิชา">
				{#each GRADES as grade (grade)}
					{@const isSelected = subjectGrade === grade}
					{@const chosenCount = selectedSubjects.filter((subject) => subject.grade === grade).length}
					<button type="button" aria-pressed={isSelected} onclick={() => (subjectGrade = grade)} class="tab justify-center px-2.5 max-sm:px-1 {isSelected ? 'tab-active' : ''}">
						ม.{grade}{#if chosenCount}<span class="count {isSelected ? 'count-active' : ''}">{chosenCount}</span>{/if}
					</button>
				{/each}
			</div>
			<div class="flex max-h-56 flex-wrap gap-2 overflow-y-auto" role="group" aria-labelledby="subject-label">
				{#each subjectsOfGrade as subject (subject.id)}
					{@const isSelected = selectedSubjectIds.includes(subject.id)}
					<button
						type="button"
						aria-pressed={isSelected}
						onclick={() => toggleSubject(subject.id, isSelected)}
						class="min-h-10 rounded-md border px-3 py-1.5 text-left text-body max-lg:min-h-11 {isSelected
							? 'border-brand-600 bg-brand-600 text-white'
							: 'border-line text-ink-soft hover:bg-page'}"><span class="mono font-medium">{subject.code}</span> {subject.name}</button
					>
				{:else}
					<p class="text-small text-ink-faint">ยังไม่มีรายวิชาของ ม.{subjectGrade} — เพิ่มได้ที่หน้า<a href="/admin/subjects" class="text-brand-600 hover:underline">รายวิชา</a></p>
				{/each}
			</div>
			{#if selectedSubjects.length}
				<p class="mt-2 text-small text-ink-faint">
					เลือกแล้ว {selectedSubjects.length} วิชา: {selectedSubjects.map((subject) => subject.code).join(', ')}
				</p>
			{/if}
		</div>
		{#if teacherForm.id}<p class="text-small text-ink-faint">เปลี่ยน PIN ได้จากปุ่มรูปกุญแจในตาราง</p>{/if}
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isTeacherModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={saveTeacher}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={isPinModalOpen} title="ตั้ง PIN ของครู{teacherForPin?.name ?? ''}">
	<div class="grid gap-4">
		<div>
			<label class="label" for="new-pin">PIN ใหม่ (ตัวเลข {PIN_LENGTH} หลัก)</label>
			<input
				id="new-pin"
				class="input mono w-32 text-center tracking-[0.3em]"
				inputmode="numeric"
				autocomplete="off"
				maxlength={PIN_LENGTH}
				bind:value={newPin}
				oninput={() => (newPin = keepDigitsOnly(newPin))}
			/>
		</div>
		<p class="text-small text-ink-faint">
			{#if teacherForPin?.hasPin}PIN เดิมจะใช้ไม่ได้ และทุกเครื่องที่ครูเคยเข้าสู่ระบบไว้จะถูกออกจากระบบ · {/if}ปลดล็อกให้ด้วยถ้าครูใส่ PIN ผิดจนถูกล็อก
		</p>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isPinModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={saveNewPin}>บันทึก PIN</button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบครูออกจากระบบ">
	<p class="text-body text-ink-soft">
		ต้องการลบ <span class="font-medium text-ink">{teacherToDelete?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูประจำชั้นทุกห้อง (ประวัติการเช็คชื่อยังอยู่)
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeleteTeacher}>ลบ</button>
	{/snippet}
</Modal>
