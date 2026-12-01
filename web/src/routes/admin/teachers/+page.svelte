<script lang="ts">
	import { app, PIN_LENGTH, type Teacher } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, KeyRound } from '@lucide/svelte';

	const getHomeroomsOf = (teacherId: string) => app.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(teacherId));
	const keepDigitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, PIN_LENGTH);
	const isValidPin = (pin: string) => pin.length === PIN_LENGTH;

	// ----- add / edit -----
	let isTeacherModalOpen = $state(false);
	let teacherForm = $state<{ id?: string; name: string; pin: string }>({ name: '', pin: '' });
	let selectedHomeroomIds = $state<string[]>([]);

	function openAddTeacher() {
		teacherForm = { name: '', pin: '' };
		selectedHomeroomIds = [];
		isTeacherModalOpen = true;
	}
	function openEditTeacher(teacher: Teacher) {
		teacherForm = { id: teacher.id, name: teacher.name, pin: '' };
		selectedHomeroomIds = getHomeroomsOf(teacher.id).map((classroom) => classroom.id);
		isTeacherModalOpen = true;
	}
	function toggleHomeroom(classroomId: string, isSelected: boolean) {
		selectedHomeroomIds = isSelected ? selectedHomeroomIds.filter((selectedId) => selectedId !== classroomId) : [...selectedHomeroomIds, classroomId];
	}
	async function saveTeacher() {
		if (!teacherForm.name.trim()) return app.showToast('กรุณากรอกชื่อครู', 'error');
		if (!teacherForm.id && !isValidPin(teacherForm.pin)) return app.showToast(`กรุณาตั้ง PIN เป็นตัวเลข ${PIN_LENGTH} หลัก`, 'error');
		const teacher = { ...teacherForm, name: teacherForm.name.trim() };
		const homeroomIds = $state.snapshot(selectedHomeroomIds);
		const successMessage = teacher.id ? 'บันทึกข้อมูลครูแล้ว' : `เพิ่มครู${teacher.name}แล้ว`;
		if (await app.runAction(() => app.upsertTeacher(teacher, homeroomIds), successMessage)) isTeacherModalOpen = false;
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
		if (!teacher) return;
		if (!isValidPin(newPin)) return app.showToast(`PIN ต้องเป็นตัวเลข ${PIN_LENGTH} หลัก`, 'error');
		if (await app.runAction(() => app.setTeacherPin(teacher.id, newPin), `ตั้ง PIN ของครู${teacher.name}แล้ว`)) {
			isPinModalOpen = false;
			newPin = '';
		}
	}

	// ----- delete -----
	let teacherToDelete = $state<Teacher | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeleteTeacher() {
		const teacher = teacherToDelete;
		if (teacher && (await app.runAction(() => app.deleteTeacher(teacher.id), 'ลบครูแล้ว'))) isDeleteModalOpen = false;
	}
</script>

<PageHeader title="จัดการครู" subtitle="ครูเข้าสู่ระบบด้วยการเลือกชื่อ + PIN {PIN_LENGTH} หลักที่แอดมินตั้งให้ · ตั้ง PIN ใหม่เมื่อครูลืม หรือทำเครื่องหาย">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAddTeacher}><Plus size={16} />เพิ่มครู</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ครู</th><th class="th">PIN</th><th class="th">ครูประจำชั้น</th><th class="th w-32"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each app.teachers as teacher (teacher.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td">
							<div class="flex items-center gap-3">
								<div class="flex size-9 items-center justify-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-700">
									{teacher.name.slice(0, 1)}
								</div>
								<span class="font-medium text-slate-900">{teacher.name}</span>
							</div>
						</td>
						<td class="td">
							{#if !teacher.hasPin}
								<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">ยังไม่มี PIN</span>
							{:else if teacher.locked}
								<span class="chip bg-rose-50 text-rose-700 ring-rose-200">ถูกล็อก (ใส่ PIN ผิด)</span>
							{:else}
								<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200">ตั้งแล้ว</span>
							{/if}
						</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each getHomeroomsOf(teacher.id) as classroom}<span class="chip bg-slate-50 text-slate-700 ring-slate-200">{classroom.name}</span
									>{:else}<span class="text-[12px] text-slate-400">—</span>{/each}
							</div>
						</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									onclick={() => openSetPin(teacher)}
									aria-label="ตั้ง PIN"
									title="ตั้ง PIN"><KeyRound size={16} /></button
								>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									onclick={() => openEditTeacher(teacher)}
									aria-label="แก้ไข"
									title="แก้ไข"><Pencil size={16} /></button
								>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบ"
									title="ลบ"
									onclick={() => {
										teacherToDelete = teacher;
										isDeleteModalOpen = true;
									}}><Trash2 size={16} /></button
								>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isTeacherModalOpen} title={teacherForm.id ? 'แก้ไขข้อมูลครู' : 'เพิ่มครู'}>
	<div class="grid gap-4">
		<div>
			<label class="label" for="teacher-name">ชื่อ - สกุล (แสดงในหน้าเข้าสู่ระบบ)</label><input
				id="teacher-name"
				class="input"
				bind:value={teacherForm.name}
			/>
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
			<p class="label">ครูประจำชั้นห้อง</p>
			<div class="flex flex-wrap gap-2">
				{#each app.classrooms as classroom}
					{@const isSelected = selectedHomeroomIds.includes(classroom.id)}
					<button
						type="button"
						aria-pressed={isSelected}
						onclick={() => toggleHomeroom(classroom.id, isSelected)}
						class="rounded-md border px-3 py-1 text-[13px] {isSelected
							? 'border-brand-600 bg-brand-600 text-white'
							: 'border-line text-slate-600 hover:bg-slate-50'}">{classroom.name}</button
					>
				{/each}
			</div>
		</div>
		{#if teacherForm.id}<p class="text-[12px] text-slate-500">เปลี่ยน PIN ได้จากปุ่มรูปกุญแจในตาราง</p>{/if}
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
		<p class="text-[12px] text-slate-500">
			{#if teacherForPin?.hasPin}PIN เดิมจะใช้ไม่ได้ และทุกเครื่องที่ครูเคยเข้าสู่ระบบไว้จะถูกออกจากระบบ · {/if}ปลดล็อกให้ด้วยถ้าครูใส่ PIN ผิดจนถูกล็อก
		</p>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isPinModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={saveNewPin}>บันทึก PIN</button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบครูออกจากระบบ">
	<p class="text-[13px] text-slate-600">
		ต้องการลบ <span class="font-medium text-slate-900">{teacherToDelete?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูประจำชั้นทุกห้อง (ประวัติการเช็คชื่อยังอยู่)
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeleteTeacher}>ลบ</button>
	{/snippet}
</Modal>
