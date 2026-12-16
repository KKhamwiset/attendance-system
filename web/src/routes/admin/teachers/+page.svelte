<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import type { Department, Teacher } from '#lib/types.js';
	import { DEPARTMENTS, DEPARTMENT_LABELS, DEPARTMENT_SHORT_LABELS } from '#lib/utils/departments.js';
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
	import { Plus, Pencil, Trash2, KeyRound, Upload, LoaderCircle, Check, CircleAlert, Lock, Search, X } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];
	type TeacherGradeFilter = 'all' | 'none' | number;
	let gradeFilter = $state<TeacherGradeFilter>('all');
	type DepartmentFilter = 'all' | 'none' | Department;
	let departmentFilter = $state<DepartmentFilter>('all');
	const departmentFilterLabel = (filter: DepartmentFilter) => {
		if (filter === 'all') {
			return 'ทุกฝ่าย';
		}
		if (filter === 'none') {
			return 'ยังไม่ระบุฝ่าย';
		}
		return DEPARTMENT_LABELS[filter];
	};
	const matchesDepartmentFilter = (teacher: Teacher, filter: DepartmentFilter) => {
		if (filter === 'all') {
			return true;
		}
		const departments = teacher.departments ?? [];
		if (filter === 'none') {
			return departments.length === 0;
		}
		return departments.some((entry) => entry.department === filter);
	};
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
			if (!matchesGradeFilter(teacher, gradeFilter) || !matchesDepartmentFilter(teacher, departmentFilter)) {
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
			const label = gradeFilter === 'none' ? 'ยังไม่ได้เป็นครูที่ปรึกษา' : `ม.${gradeFilter}`;
			return filteredTeachers.length ? [{ key: String(gradeFilter), label, teachers: filteredTeachers }] : [];
		}
		const byGrade = new Map<string, { key: string; label: string; teachers: Teacher[] }>();
		for (const teacher of filteredTeachers) {
			const primaryGrade = getHomeroomsOf(teacher.id)[0]?.grade ?? null;
			const key = primaryGrade === null ? 'none' : String(primaryGrade);
			if (!byGrade.has(key)) {
				byGrade.set(key, {
					key,
					label: primaryGrade === null ? 'ยังไม่ได้เป็นครูที่ปรึกษา' : `ม.${primaryGrade}`,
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
	let selectedDepartments = $state<Department[]>([]);
	let headOfDepartments = $state<Department[]>([]);
	function toggleHeadOf(department: Department, isHead: boolean) {
		headOfDepartments = isHead
			? [...headOfDepartments.filter((entry) => entry !== department), department]
			: headOfDepartments.filter((entry) => entry !== department);
	}
	// the subject dropdown lists one grade at a time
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
		selectedDepartments = [];
		headOfDepartments = [];
		subjectGrade = 1;
		isTeacherModalOpen = true;
	}
	function openEditTeacher(teacher: Teacher) {
		teacherForm = { id: teacher.id, ...splitTeacherName(teacher.name), pin: '' };
		const homerooms = getHomeroomsOf(teacher.id);
		selectedHomeroomIds = homerooms.map((classroom) => classroom.id);
		selectedSubjectIds = teacher.subjectIds ?? [];
		selectedDepartments = (teacher.departments ?? []).map((entry) => entry.department);
		headOfDepartments = (teacher.departments ?? []).filter((entry) => entry.isHead).map((entry) => entry.department);
		subjectGrade = academicStore.subjects.find((subject) => selectedSubjectIds.includes(subject.id))?.grade ?? homerooms[0]?.grade ?? 1;
		isTeacherModalOpen = true;
	}
	function addSubject(subjectId: string) {
		if (subjectId && !selectedSubjectIds.includes(subjectId)) {
			selectedSubjectIds = [...selectedSubjectIds, subjectId];
		}
	}
	function removeSubject(subjectId: string) {
		selectedSubjectIds = selectedSubjectIds.filter((selectedId) => selectedId !== subjectId);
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
		const departments = DEPARTMENTS.filter((department) => selectedDepartments.includes(department)).map((department) => ({
			department,
			isHead: headOfDepartments.includes(department)
		}));
		const successMessage = teacher.id ? 'บันทึกข้อมูลครูแล้ว' : `เพิ่มครู${teacher.name}แล้ว`;
		if (await toastStore.runAction(() => teacherStore.upsert(teacher, homeroomIds, subjectIds, departments), successMessage)) {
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
		<Button onclick={openAddTeacher}><Plus size={16} />เพิ่มครู</Button>
	{/snippet}
</PageHeader>

{#snippet pinStatus(teacher: Teacher)}
	{#if !teacher.hasPin}
		<Badge>
			<CircleAlert size={13} class="shrink-0 text-late" />ยังไม่มี PIN
		</Badge>
	{:else if teacher.locked}
		<Badge variant="destructive">
			<Lock size={13} class="shrink-0 text-absent" />ถูกล็อก (ใส่ PIN ผิด)
		</Badge>
	{:else}
		<Badge class="text-ink-soft">
			<Check size={13} class="shrink-0 text-present" />ตั้งแล้ว
		</Badge>
	{/if}
{/snippet}
{#snippet departmentBadges(teacher: Teacher)}
	{#if teacher.departments?.length}
		<div class="mt-1 flex flex-wrap gap-1.5">
			{#each teacher.departments as entry (entry.department)}
				<Badge title={DEPARTMENT_LABELS[entry.department]}>
					ฝ่าย{DEPARTMENT_SHORT_LABELS[entry.department]}{#if entry.isHead}<span class="font-semibold text-ink">· หัวหน้า</span>{/if}
				</Badge>
			{/each}
		</div>
	{/if}
{/snippet}
{#snippet homerooms(teacherId: string)}
	<div class="flex flex-wrap gap-1.5">
		{#each getHomeroomsOf(teacherId) as classroom}<Badge>{classroom.name}</Badge>{:else}<span class="text-small text-ink-faint max-sm:hidden">—</span>{/each}
	</div>
{/snippet}

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<ToggleGroup.Root
			type="single"
			class="tab-strip"
			aria-label="ระดับชั้น"
			value={String(gradeFilter)}
			onValueChange={(nextFilter) => (gradeFilter = nextFilter === 'all' || nextFilter === 'none' ? nextFilter : Number(nextFilter))}
		>
			<ToggleGroup.Item value="all" class="px-2.5 lg:px-3">
				ทั้งหมด<Badge variant="count" class={gradeFilter === 'all' ? 'count-active' : ''}>{sortedTeachers.length}</Badge>
			</ToggleGroup.Item>
			{#each GRADES as grade (grade)}
				<ToggleGroup.Item value={String(grade)} class="px-2.5 lg:px-3">
					ม.{grade}<Badge variant="count" class={gradeFilter === grade ? 'count-active' : ''}>{countForFilter(grade)}</Badge>
				</ToggleGroup.Item>
			{/each}
			{#if hasUnassignedTeachers}
				<ToggleGroup.Item value="none" class="px-2.5 lg:px-3">
					ไม่เป็นที่ปรึกษา<Badge variant="count" class={gradeFilter === 'none' ? 'count-active' : ''}>{countForFilter('none')}</Badge>
				</ToggleGroup.Item>
			{/if}
		</ToggleGroup.Root>
		<div class="flex w-full flex-wrap gap-2 sm:w-auto">
			<Select.Root type="single" value={departmentFilter} onValueChange={(nextFilter) => (departmentFilter = nextFilter as DepartmentFilter)}>
				<Select.Trigger class="w-full sm:w-56" aria-label="กรองตามฝ่าย">{departmentFilterLabel(departmentFilter)}</Select.Trigger>
				<Select.Content>
					<Select.Item value="all" label="ทุกฝ่าย" />
					{#each DEPARTMENTS as department (department)}
						<Select.Item value={department} label={DEPARTMENT_LABELS[department]} />
					{/each}
					<Select.Item value="none" label="ยังไม่ระบุฝ่าย" />
				</Select.Content>
			</Select.Root>
			<div class="relative w-full sm:w-56">
				<Search size={18} class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint" />
				<Input class="pl-10" placeholder="ค้นหาครูหรือห้อง" bind:value={searchText} />
			</div>
		</div>
	</div>
	<div class="overflow-x-auto">
		<Table.Root class="w-full">
			<Table.Header>
				<Table.Row><Table.Head>ครู</Table.Head><Table.Head class="max-sm:hidden">PIN</Table.Head><Table.Head class="max-sm:hidden">ครูที่ปรึกษา</Table.Head><Table.Head class="text-right">จัดการ</Table.Head></Table.Row>
			</Table.Header>
			<Table.Body class="divide-y divide-line">
				{#each teacherGroups as group (group.key)}
					<Table.Row class="bg-page/70">
						<Table.Cell variant="plain" colspan={4} class="px-4 py-1.5 text-small font-semibold text-ink-soft">
							{group.label}<span class="ml-1.5 font-normal text-ink-faint">· {group.teachers.length} คน</span>
						</Table.Cell>
					</Table.Row>
					{#each group.teachers as teacher (teacher.id)}
						<Table.Row class="hover:bg-page/70">
							<Table.Cell>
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
										{@render departmentBadges(teacher)}
										<!-- on phones the PIN and homeroom columns fold in under the name -->
										<div class="mt-1 flex flex-wrap items-center gap-1.5 sm:hidden">{@render pinStatus(teacher)}{@render homerooms(teacher.id)}</div>
									</div>
								</div>
							</Table.Cell>
							<Table.Cell class="max-sm:hidden">{@render pinStatus(teacher)}</Table.Cell>
							<Table.Cell class="max-sm:hidden">{@render homerooms(teacher.id)}</Table.Cell>
							<Table.Cell>
								<div class="flex justify-end gap-1.5">
									<Button
										variant="row"
										onclick={() => openSetPin(teacher)}
										aria-label="ตั้ง PIN ของครู {teacher.name}"
									>
										<KeyRound size={15} /><span class="row-label">ตั้ง PIN</span>
									</Button>
									<Button
										variant="row"
										onclick={() => openEditTeacher(teacher)}
										aria-label="แก้ไขข้อมูลครู {teacher.name}"
									>
										<Pencil size={15} /><span class="row-label">แก้ไข</span>
									</Button>
									<Button
										variant="row-destructive"
										aria-label="ลบครู {teacher.name}"
										onclick={() => {
											teacherToDelete = teacher;
											isDeleteModalOpen = true;
										}}
									>
										<Trash2 size={15} /><span class="row-label">ลบ</span>
									</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{/each}
				{:else}
					<Table.Row><Table.Cell variant="plain" colspan={4} class="px-4 py-10 text-center text-body text-ink-faint">ไม่พบครู</Table.Cell></Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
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
						<Button variant="row" disabled={isUpdatingAvatar} onclick={() => avatarFileInput?.click()}>
							{#if isUpdatingAvatar}<LoaderCircle size={14} class="animate-spin" />{:else}<Upload size={14} />{/if}
							{editingTeacherRecord.hasAvatar ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}
						</Button>
						{#if editingTeacherRecord.hasAvatar}
							<Button variant="row-destructive" disabled={isUpdatingAvatar} onclick={removeEditingTeacherAvatar}>ลบรูป</Button>
						{/if}
					</div>
				</div>
			</div>
		{/if}
		<div>
			<div class="grid gap-3 sm:grid-cols-[8.5rem_1fr_1fr]">
				<div>
					<Label  for="teacher-prefix">คำนำหน้า</Label>
					<Input id="teacher-prefix" list="teacher-prefixes" autocomplete="off" placeholder="นาย" bind:value={teacherForm.prefix} />
				</div>
				<div>
					<Label  for="teacher-first-name">ชื่อ</Label>
					<Input id="teacher-first-name" autocomplete="off" bind:value={teacherForm.firstName} />
				</div>
				<div>
					<Label  for="teacher-last-name">นามสกุล</Label>
					<Input id="teacher-last-name" autocomplete="off" bind:value={teacherForm.lastName} />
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
				<Label  for="teacher-pin">PIN (ตัวเลข {PIN_LENGTH} หลัก)</Label>
				<Input
					id="teacher-pin"
					class="mono w-32 text-center tracking-[0.3em]"
					inputmode="numeric"
					autocomplete="off"
					maxlength={PIN_LENGTH}
					bind:value={teacherForm.pin}
					oninput={() => (teacherForm.pin = keepDigitsOnly(teacherForm.pin))}
				/>
			</div>
		{/if}
		<div>
			<p class="label" id="homeroom-label">ครูที่ปรึกษาห้อง <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></p>
			<ToggleGroup.Root type="multiple" class="flex flex-wrap gap-2" aria-labelledby="homeroom-label" bind:value={selectedHomeroomIds}>
				{#each classroomStore.classrooms as classroom}
					<ToggleGroup.Item value={classroom.id} variant="chip">{classroom.name}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		</div>
		<div>
			<p class="label" id="department-label">ฝ่าย <span class="font-normal text-ink-faint">(เลือกได้มากกว่า 1 ฝ่าย)</span></p>
			<ToggleGroup.Root type="multiple" class="flex flex-wrap gap-2" aria-labelledby="department-label" bind:value={selectedDepartments}>
				{#each DEPARTMENTS as department (department)}
					<ToggleGroup.Item value={department} variant="chip">{DEPARTMENT_LABELS[department]}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
			{#if selectedDepartments.length}
				<div class="mt-2.5 grid gap-1.5">
					{#each DEPARTMENTS.filter((department) => selectedDepartments.includes(department)) as department (department)}
						<label class="flex items-center gap-2 text-small text-ink-soft">
							<Checkbox
								checked={headOfDepartments.includes(department)}
								onCheckedChange={(isHead) => toggleHeadOf(department, isHead === true)}
							/>
							เป็นหัวหน้าฝ่าย{DEPARTMENT_LABELS[department]}
						</label>
					{/each}
				</div>
			{/if}
		</div>
		<div>
			<p class="label" id="subject-label">วิชาที่สอน <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></p>
			<div class="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
				<Select.Root type="single" value={String(subjectGrade)} onValueChange={(grade) => (subjectGrade = Number(grade))}>
					<Select.Trigger aria-label="ระดับชั้นของรายวิชา">ม.{subjectGrade}</Select.Trigger>
					<Select.Content>
						{#each GRADES as grade (grade)}<Select.Item value={String(grade)} label="ม.{grade}" />{/each}
					</Select.Content>
				</Select.Root>
				<Select.Root type="single" bind:value={() => '', addSubject} disabled={!subjectsOfGrade.length}>
					<Select.Trigger aria-labelledby="subject-label">
						{subjectsOfGrade.length ? 'เลือกวิชาที่จะเพิ่ม…' : `ยังไม่มีรายวิชาของ ม.${subjectGrade}`}
					</Select.Trigger>
					<Select.Content>
						{#each subjectsOfGrade as subject (subject.id)}
							<Select.Item value={subject.id} label="{subject.code} {subject.name}" disabled={selectedSubjectIds.includes(subject.id)} />
						{/each}
					</Select.Content>
				</Select.Root>
			</div>
			{#if selectedSubjects.length}
				<ul class="mt-2.5 flex flex-wrap gap-2" aria-label="วิชาที่เลือกแล้ว">
					{#each selectedSubjects as subject (subject.id)}
						<li class="chip max-w-full py-0 pr-0 text-body">
							<span class="truncate"><span class="mono">{subject.code}</span> {subject.name}</span>
							<button
								type="button"
								class="flex size-9 shrink-0 items-center justify-center rounded-md text-ink-faint max-lg:size-11 hover:bg-page hover:text-absent-ink"
								aria-label="เอาวิชา {subject.code} {subject.name} ออก"
								onclick={() => removeSubject(subject.id)}
							>
								<X size={15} />
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
		{#if teacherForm.id}<p class="text-small text-ink-faint">เปลี่ยน PIN ได้จากปุ่มรูปกุญแจในตาราง</p>{/if}
	</div>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isTeacherModalOpen = false)}>ยกเลิก</Button>
		<Button onclick={saveTeacher}>บันทึก</Button>
	{/snippet}
</Modal>

<Modal bind:open={isPinModalOpen} title="ตั้ง PIN ของครู{teacherForPin?.name ?? ''}">
	<div class="grid gap-4">
		<div>
			<Label  for="new-pin">PIN ใหม่ (ตัวเลข {PIN_LENGTH} หลัก)</Label>
			<Input
				id="new-pin"
				class="mono w-32 text-center tracking-[0.3em]"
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
		<Button variant="outline" onclick={() => (isPinModalOpen = false)}>ยกเลิก</Button>
		<Button onclick={saveNewPin}>บันทึก PIN</Button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบครูออกจากระบบ">
	<p class="text-body text-ink-soft">
		ต้องการลบ <span class="font-medium text-ink">{teacherToDelete?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูที่ปรึกษาทุกห้อง (ประวัติการเช็คชื่อยังอยู่)
	</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</Button>
		<Button variant="destructive" onclick={confirmDeleteTeacher}>ลบ</Button>
	{/snippet}
</Modal>
