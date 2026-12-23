<script lang="ts">
	import { Label } from "#lib/components/ui/label/index.js";
	import { Badge } from "#lib/components/ui/badge/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import type { Classroom } from "#lib/types.js";
	import { classroomStore } from "#lib/stores/classrooms.svelte.js";
	import { studentStore } from "#lib/stores/students.svelte.js";
	import { teacherStore } from "#lib/stores/teachers.svelte.js";
	import { toastStore } from "#lib/stores/toast.svelte.js";
	import PageHeader from "#lib/components/ui/PageHeader.svelte";
	import Modal from "#lib/components/ui/Modal.svelte";
	import HoverCard from "#lib/components/ui/HoverCard.svelte";
	import TeacherCard from "./TeacherCard.svelte";
	import {
		Plus,
		Pencil,
		Trash2,
		Search,
		Check,
		Users,
		CircleAlert,
		CalendarDays,
	} from "@lucide/svelte";

	/** 0 = all grades. */
	let gradeFilter = $state(0);
	let searchText = $state("");
	const filteredClassrooms = $derived(
		classroomStore.classrooms
			.filter(
				(classroom) =>
					(!gradeFilter || classroom.grade === gradeFilter) &&
					(!searchText ||
						classroom.name.includes(searchText) ||
						classroom.room.includes(searchText)),
			)
			.sort((first, second) =>
				first.name.localeCompare(second.name, "th"),
			),
	);

	// Add / edit classroom
	let isClassroomModalOpen = $state(false);
	let classroomForm = $state<Omit<Classroom, "id" | "timetableUpdatedAt"> & { id?: string }>({
		name: "",
		grade: 4,
		room: "",
		homeroomTeacherIds: [],
	});
	let teacherSearch = $state("");
	const filteredTeachers = $derived(
		teacherStore.teachers.filter(
			(teacher) => !teacherSearch || teacher.name.includes(teacherSearch),
		),
	);

	function openAddClassroom() {
		classroomForm = {
			name: "",
			grade: 4,
			room: "",
			homeroomTeacherIds: [],
		};
		teacherSearch = "";
		isClassroomModalOpen = true;
	}
	function openEditClassroom(classroom: Classroom) {
		classroomForm = $state.snapshot(classroom);
		teacherSearch = "";
		isClassroomModalOpen = true;
	}
	function toggleHomeroomTeacher(teacherId: string) {
		classroomForm.homeroomTeacherIds =
			classroomForm.homeroomTeacherIds.includes(teacherId)
				? classroomForm.homeroomTeacherIds.filter(
						(selectedId) => selectedId !== teacherId,
					)
				: [...classroomForm.homeroomTeacherIds, teacherId];
	}
	async function saveClassroom() {
		if (!classroomForm.name || !classroomForm.room) {
			return toastStore.show("กรุณากรอกชื่อห้องและสถานที่", "error");
		}
		const classroom = $state.snapshot(classroomForm);
		const successMessage = classroom.id
			? `บันทึกห้อง ${classroom.name} แล้ว`
			: `เพิ่มห้อง ${classroom.name} แล้ว`;
		if (
			await toastStore.runAction(
				() => classroomStore.upsert(classroom, true),
				successMessage,
			)
		) {
			isClassroomModalOpen = false;
		}
	}

	// Delete classroom
	let classroomToDelete = $state<Classroom | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteClassroom() {
		const classroom = classroomToDelete;
		if (
			classroom &&
			(await toastStore.runAction(
				() => classroomStore.delete(classroom.id),
				`ลบห้อง ${classroom.name} แล้ว`,
				`กำลังลบห้อง ${classroom.name}...`,
			))
		) {
			isDeleteModalOpen = false;
		}
	}
</script>

<PageHeader
	title="จัดการห้องเรียน"
	subtitle="เพิ่ม/ลบห้องเรียน และกำหนดครูที่ปรึกษาของแต่ละห้อง"
>
	{#snippet actions()}
		<Button variant="outline" href="/admin/timetable"><CalendarDays size={16} />ตารางเรียน</Button>
		<Button onclick={openAddClassroom}>
			<Plus size={16} />เพิ่มห้องเรียน
		</Button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div
		class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3"
	>
		<ToggleGroup.Root
			type="single"
			class="tab-strip"
			aria-label="ระดับชั้น"
			value={String(gradeFilter)}
			onValueChange={(nextGrade) => (gradeFilter = Number(nextGrade))}
		>
			{#each [0, 1, 2, 3, 4, 5, 6] as grade}
				{@const isSelected = gradeFilter === grade}
				{@const roomCount = grade
					? classroomStore.classrooms.filter(
							(classroom) => classroom.grade === grade,
						).length
					: classroomStore.classrooms.length}
				<ToggleGroup.Item value={String(grade)} class="px-2.5 lg:px-3">
					{grade ? `ม.${grade}` : "ทั้งหมด"}<Badge variant="count"
						class={isSelected ? 'count-active' : ''}
					>
						{roomCount}
					</Badge>
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
		<div class="relative w-full sm:w-56">
			<Search
				size={18}
				class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-faint"
			/>
			<Input
				class="pl-10"
				placeholder="ค้นหาห้อง"
				bind:value={searchText}
			/>
		</div>
	</div>
	<!-- Mobile stacked rows: keep student count and actions immediately visible without horizontal scrolling -->
	<ul class="divide-y divide-line sm:hidden">
		{#each filteredClassrooms as classroom (classroom.id)}
			<li class="px-4 py-3.5">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<a href="/admin/rooms/{classroom.id}" class="text-lead font-semibold text-ink hover:text-brand-700 hover:underline">
							{classroom.name}
						</a>
						<p class="mt-0.5 text-small text-ink-soft">
							{classroom.room}
						</p>
					</div>
					<div
						class="flex shrink-0 flex-wrap items-center justify-end gap-1.5"
					>
						<Button
							variant="row"
							href="/admin/rooms/{classroom.id}"
							aria-label="จัดการรายชื่อนักเรียนห้อง {classroom.name}"
						>
							<Users size={15} /><span class="row-label">
								นักเรียน
							</span>
						</Button>
						<Button
							variant="row"
							onclick={() => openEditClassroom(classroom)}
							aria-label="แก้ไขห้อง {classroom.name}"
						>
							<Pencil size={15} /><span class="row-label">
								แก้ไข
							</span>
						</Button>
						<Button
							variant="row-destructive"
							aria-label="ลบห้อง {classroom.name}"
							onclick={() => {
								classroomToDelete = classroom;
								isDeleteModalOpen = true;
							}}
						>
							<Trash2 size={15} /><span class="row-label">
								ลบ
							</span>
						</Button>
					</div>
				</div>
				<div
					class="mt-2.5 flex flex-wrap items-center justify-between gap-2"
				>
					<div class="flex flex-wrap gap-x-1.5 gap-y-4">
						{#each classroom.homeroomTeacherIds as teacherId}
							{@const teacher = teacherStore.getById(teacherId)}
							{#if teacher}<HoverCard class="chip relative cursor-pointer hover:border-ink before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']" label="ครู {teacher.name}">
									{#snippet trigger()}{teacher.name}{/snippet}
									<TeacherCard {teacher} />
								</HoverCard>{/if}
						{:else}
							<Badge class="text-ink-soft">
								<CircleAlert
									size={13}
									class="shrink-0 text-late"
								/>ยังไม่กำหนด
							</Badge>
						{/each}
					</div>
					<a
						href="/admin/rooms/{classroom.id}"
						class="inline-flex min-h-10 items-center text-small font-medium whitespace-nowrap text-brand-600 tabular-nums hover:underline"
					>
						{studentStore.getByClassroom(classroom.id).length} คน
					</a>
				</div>
			</li>
		{:else}
			<li class="px-4 py-10 text-center text-body text-ink-faint">
				ไม่พบห้องเรียน
			</li>
		{/each}
	</ul>
	<!-- Desktop/tablet table -->
	<div class="hidden overflow-x-auto sm:block">
		<Table.Root class="w-full">
			<Table.Header>
				<Table.Row>
					<Table.Head class="whitespace-nowrap">ห้อง</Table.Head><Table.Head
						class="whitespace-nowrap"
					>
						สถานที่
					</Table.Head><Table.Head>ครูที่ปรึกษา</Table.Head><Table.Head
						class="whitespace-nowrap"
					>
						นักเรียน
					</Table.Head><Table.Head class="text-right">จัดการ</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body class="divide-y divide-line">
				{#each filteredClassrooms as classroom (classroom.id)}
					<Table.Row class="hover:bg-page/70">
						<Table.Cell class="whitespace-nowrap font-medium text-ink">
							<a href="/admin/rooms/{classroom.id}" class="inline-flex min-h-10 items-center hover:text-brand-700 hover:underline">{classroom.name}</a>
						</Table.Cell>
						<Table.Cell class="whitespace-nowrap text-ink-soft">
							{classroom.room}
						</Table.Cell>
						<Table.Cell>
							<div class="flex flex-wrap gap-x-1.5 gap-y-4">
								{#each classroom.homeroomTeacherIds as teacherId}
									{@const teacher =
										teacherStore.getById(teacherId)}
									{#if teacher}<HoverCard class="chip relative cursor-pointer hover:border-ink before:absolute before:-inset-y-2 before:inset-x-0 before:content-['']" label="ครู {teacher.name}">
											{#snippet trigger()}{teacher.name}{/snippet}
											<TeacherCard {teacher} />
										</HoverCard>{/if}
								{:else}
									<Badge class="text-ink-soft">
										<CircleAlert
											size={13}
											class="shrink-0 text-late"
										/>ยังไม่กำหนด
									</Badge>
								{/each}
							</div>
						</Table.Cell>
						<Table.Cell class="whitespace-nowrap tabular-nums">
							<a
								href="/admin/rooms/{classroom.id}"
								class="text-brand-600 hover:underline"
							>
								{studentStore.getByClassroom(classroom.id)
									.length} คน
							</a>
						</Table.Cell>
						<Table.Cell>
							<div class="flex justify-end gap-1.5">
								<Button
									variant="row"
									href="/admin/rooms/{classroom.id}"
									aria-label="จัดการรายชื่อนักเรียนห้อง {classroom.name}"
								>
									<Users size={15} /><span
										class="max-xl:sr-only"
									>
										นักเรียน
									</span>
								</Button>
								<Button
									variant="row"
									onclick={() => openEditClassroom(classroom)}
									aria-label="แก้ไขห้อง {classroom.name}"
								>
									<Pencil size={15} /><span
										class="max-xl:sr-only"
									>
										แก้ไข
									</span>
								</Button>
								<Button
									variant="row-destructive"
									aria-label="ลบห้อง {classroom.name}"
									onclick={() => {
										classroomToDelete = classroom;
										isDeleteModalOpen = true;
									}}
								>
									<Trash2 size={15} /><span
										class="max-xl:sr-only"
									>
										ลบ
									</span>
								</Button>
							</div>
						</Table.Cell>
					</Table.Row>
				{:else}
					<Table.Row>
						<Table.Cell variant="plain"
							colspan={5}
							class="px-4 py-10 text-center text-body text-ink-faint"
						>
							ไม่พบห้องเรียน
						</Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	</div>
</div>

<Modal
	bind:open={isClassroomModalOpen}
	title={classroomForm.id ? `แก้ไขห้อง ${classroomForm.name}` : "เพิ่มห้องเรียน"}
	size="lg"
>
	<div class="grid gap-4 sm:grid-cols-3">
		<div>
			<Label  for="classroom-name">ชื่อห้อง</Label><Input
				id="classroom-name"
				placeholder="เช่น ม.4/3"
				bind:value={classroomForm.name}
			/>
		</div>
		<div>
			<Label  for="classroom-grade">ระดับชั้น</Label>
			<Select.Root
				type="single"
				value={String(classroomForm.grade)}
				onValueChange={(grade) => (classroomForm.grade = Number(grade))}
			>
				<Select.Trigger id="classroom-grade">ม.{classroomForm.grade}</Select.Trigger>
				<Select.Content>
					{#each [1, 2, 3, 4, 5, 6] as grade}<Select.Item
							value={String(grade)}
							label="ม.{grade}"
						/>{/each}
				</Select.Content>
			</Select.Root>
		</div>
		<div>
			<Label  for="classroom-room">สถานที่</Label><Input
				id="classroom-room"
				placeholder="อาคาร / ห้อง"
				bind:value={classroomForm.room}
			/>
		</div>
	</div>

	<div class="mt-5">
		<div class="mb-2 flex items-center justify-between">
			<p class="label mb-0">
				ครูที่ปรึกษา <span class="font-normal text-ink-faint">
					(เลือกได้มากกว่า 1 คน · เลือกแล้ว {classroomForm
						.homeroomTeacherIds.length})
				</span>
			</p>
		</div>
		<Input
			class="mb-2 py-1.5"
			placeholder="ค้นหาครู"
			bind:value={teacherSearch}
		/>
		<ul
			class="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line"
		>
			{#each filteredTeachers as teacher (teacher.id)}
				{@const isSelected = classroomForm.homeroomTeacherIds.includes(
					teacher.id,
				)}
				<li>
					<button
						class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-page"
						onclick={() => toggleHomeroomTeacher(teacher.id)}
					>
						<span
							class="flex size-5 items-center justify-center rounded border {isSelected
								? 'border-brand-600 bg-brand-600 text-white'
								: 'border-line-strong'}"
						>
							{#if isSelected}<Check size={14} />{/if}
						</span>
						<span class="flex-1 text-body text-ink">
							{teacher.name}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
	{#snippet footer()}
		<Button
			variant="outline"
			onclick={() => (isClassroomModalOpen = false)}
		>
			ยกเลิก
		</Button>
		<Button onclick={saveClassroom}>บันทึก</Button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบห้องเรียน">
	<p class="text-body text-ink-soft">
		ต้องการลบห้อง <span class="font-medium text-ink">
			{classroomToDelete?.name}
		</span>
		ใช่หรือไม่? รายชื่อนักเรียน ({classroomToDelete
			? studentStore.getByClassroom(classroomToDelete.id).length
			: 0} คน) และข้อมูลการเช็คชื่อของห้องนี้จะถูกลบด้วย
	</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteModalOpen = false)}>
			ยกเลิก
		</Button>
		<Button variant="destructive" onclick={confirmDeleteClassroom}>
			ลบห้อง
		</Button>
	{/snippet}
</Modal>
