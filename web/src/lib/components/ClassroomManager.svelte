<script lang="ts">
	import { app, fullName, rateOf, type Student, to } from '#lib/store.svelte.js';
	import Modal from './Modal.svelte';
	import { Plus, Pencil, Trash2, Search, MapPin, UserRound, Settings2, ArrowLeft } from '@lucide/svelte';

	let { classroomId, back }: { classroomId: string; back: string } = $props();

	const cls = $derived(app.classroom(classroomId));
	const roster = $derived(app.studentsOf(classroomId));
	let q = $state('');
	const filtered = $derived(roster.filter((s) => !q || fullName(s).includes(q) || s.code.includes(q)));

	const records = $derived(app.classRecords(classroomId));
	const rate = (sid: string) => rateOf(records.map((v) => (v[sid] ? { [sid]: v[sid] } : {})));

	// Student modal
	let stOpen = $state(false);
	let form = $state<Omit<Student, 'id'> & { id?: string }>(blank());
	function blank() {
		return { code: '', number: (roster?.length ?? 0) + 1, prefix: 'นาย', firstName: '', lastName: '', classroomId };
	}
	function openAdd() {
		form = blank();
		stOpen = true;
	}
	function openEdit(s: Student) {
		form = { ...s };
		stOpen = true;
	}
	async function saveStudent() {
		if (!form.firstName || !form.lastName || !form.code) return app.toast('กรุณากรอกข้อมูลให้ครบ', 'err');
		const data = $state.snapshot(form);
		if (await app.act(() => app.upsertStudent(data), data.id ? 'แก้ไขข้อมูลนักเรียนแล้ว' : 'เพิ่มนักเรียนแล้ว')) stOpen = false;
	}

	// Delete confirm
	let delTarget = $state<Student | null>(null);
	let delOpen = $state(false);
	async function confirmDelete() {
		const target = delTarget;
		if (target && (await app.act(() => app.removeStudent(target.id), 'ลบนักเรียนออกจากห้องแล้ว'))) delOpen = false;
	}

	// Class info modal
	let clsOpen = $state(false);
	let clsForm = $state({ name: '', room: '', grade: 4 });
	function openClass() {
		if (!cls) return;
		clsForm = { name: cls.name, room: cls.room, grade: cls.grade };
		clsOpen = true;
	}
	async function saveClass() {
		if (!cls) return;
		const data = { ...$state.snapshot(cls), ...clsForm };
		if (await app.act(() => app.upsertClassroom(data), 'บันทึกข้อมูลห้องเรียนแล้ว')) clsOpen = false;
	}
</script>

{#if !cls}
	<div class="card p-10 text-center text-[13px] text-slate-500">ไม่พบห้องเรียน</div>
{:else}
	<a href={to(back)} class="mb-4 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800"><ArrowLeft size={16} />กลับ</a>

	<div class="card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
		<div class="flex items-center gap-4">
			<div class="flex size-14 items-center justify-center rounded-xl bg-brand-50 font-display text-[19px] font-semibold text-brand-700">{cls.name.replace('ม.', '')}</div>
			<div>
				<h1 class="text-xl font-semibold text-slate-900">ห้อง {cls.name}</h1>
				<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-slate-500">
					<span class="flex items-center gap-1"><MapPin size={14} />{cls.room}</span>
					<span class="flex items-center gap-1"><UserRound size={14} />ครูประจำชั้น: {cls.homeroomTeacherIds.map((id) => app.teacher(id)?.name).join(', ') || '—'}</span>
				</p>
			</div>
		</div>
		<div class="flex gap-2">
			<button class="btn-ghost" onclick={openClass}><Settings2 size={16} />แก้ไขข้อมูลห้อง</button>
			<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มนักเรียน</button>
		</div>
	</div>

	<div class="card overflow-hidden">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
			<p class="px-1 text-[13px] text-slate-500">นักเรียนทั้งหมด <span class="text-[16px] font-semibold">{roster.length}</span> คน</p>
			<div class="relative w-full sm:w-72">
				<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
				<input class="input py-1.5 pl-9" placeholder="ค้นหาชื่อหรือรหัส" bind:value={q} />
			</div>
		</div>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr><th class="th w-16">เลขที่</th><th class="th">รหัส</th><th class="th">ชื่อ - สกุล</th><th class="th">อัตราการมาเรียน</th><th class="th w-28"></th></tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each filtered as s (s.id)}
						{@const r = rate(s.id)}
						<tr class="group hover:bg-slate-50/70">
							<td class="td mono text-slate-500">{s.number}</td>
							<td class="td mono text-slate-500">{s.code}</td>
							<td class="td font-medium text-slate-800">{fullName(s)}</td>
							<td class="td">
								{#if r}
									<div class="flex items-center gap-2">
										<div class="h-1.5 w-24 rounded-full bg-slate-100">
											<div class="h-1.5 rounded-full {r >= 90 ? 'bg-emerald-500' : r >= 80 ? 'bg-mark-400' : 'bg-rose-500'}" style="width:{r}%"></div>
										</div>
										<span class="text-[12px] tabular-nums text-slate-500">{r}%</span>
									</div>
								{:else}<span class="text-[12px] text-slate-400">ยังไม่มีข้อมูล</span>{/if}
							</td>
							<td class="td">
								<div class="flex justify-end gap-1">
									<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openEdit(s)} aria-label="แก้ไข"><Pencil size={16} /></button>
									<button
										class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
										onclick={() => {
											delTarget = s;
											delOpen = true;
										}}
										aria-label="ลบ"><Trash2 size={16} /></button
									>
								</div>
							</td>
						</tr>
					{:else}
						<tr><td colspan="5" class="px-4 py-10 text-center text-[13px] text-slate-500">ไม่พบนักเรียน</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>

	<Modal bind:open={stOpen} title={form.id ? 'แก้ไขข้อมูลนักเรียน' : 'เพิ่มนักเรียน'}>
		<div class="grid grid-cols-6 gap-4">
			<div class="col-span-3"><label class="label" for="code">รหัสนักเรียน</label><input id="code" class="input" bind:value={form.code} placeholder="66xxx" /></div>
			<div class="col-span-3"><label class="label" for="num">เลขที่</label><input id="num" class="input" type="number" bind:value={form.number} /></div>
			<div class="col-span-2">
				<label class="label" for="prefix">คำนำหน้า</label>
				<select id="prefix" class="input" bind:value={form.prefix}>
					<option>นาย</option><option>นางสาว</option><option>เด็กชาย</option><option>เด็กหญิง</option>
				</select>
			</div>
			<div class="col-span-2"><label class="label" for="fn">ชื่อ</label><input id="fn" class="input" bind:value={form.firstName} /></div>
			<div class="col-span-2"><label class="label" for="ln">นามสกุล</label><input id="ln" class="input" bind:value={form.lastName} /></div>
		</div>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (stOpen = false)}>ยกเลิก</button>
			<button class="btn-primary" onclick={saveStudent}>บันทึก</button>
		{/snippet}
	</Modal>

	<Modal bind:open={delOpen} title="ลบนักเรียน">
		<p class="text-[13px] text-slate-600">ต้องการลบ <span class="font-medium text-slate-900">{delTarget && fullName(delTarget)}</span> ออกจากห้อง {cls.name} ใช่หรือไม่?</p>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (delOpen = false)}>ยกเลิก</button>
			<button class="btn-danger" onclick={confirmDelete}>ลบ</button>
		{/snippet}
	</Modal>

	<Modal bind:open={clsOpen} title="แก้ไขข้อมูลห้องเรียน">
		<div class="grid grid-cols-2 gap-4">
			<div><label class="label" for="cn">ชื่อห้อง</label><input id="cn" class="input" bind:value={clsForm.name} /></div>
			<div>
				<label class="label" for="cg">ระดับชั้น</label>
				<select id="cg" class="input" bind:value={clsForm.grade}>
					{#each [1, 2, 3, 4, 5, 6] as g}<option value={g}>มัธยมศึกษาปีที่ {g}</option>{/each}
				</select>
			</div>
			<div class="col-span-2"><label class="label" for="cr">สถานที่ / ห้อง</label><input id="cr" class="input" bind:value={clsForm.room} /></div>
		</div>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (clsOpen = false)}>ยกเลิก</button>
			<button class="btn-primary" onclick={saveClass}>บันทึก</button>
		{/snippet}
	</Modal>
{/if}
