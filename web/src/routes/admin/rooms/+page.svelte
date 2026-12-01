<script lang="ts">
	import { app, type Classroom } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, Search, Check, Users } from '@lucide/svelte';

	let grade = $state(0);
	let q = $state('');
	const list = $derived(
		app.classrooms
			.filter((c) => (!grade || c.grade === grade) && (!q || c.name.includes(q) || c.room.includes(q)))
			.sort((a, b) => a.name.localeCompare(b.name, 'th'))
	);

	let open = $state(false);
	let form = $state<Omit<Classroom, 'id'> & { id?: string }>({ name: '', grade: 4, room: '', homeroomTeacherIds: [] });
	let tq = $state('');
	const teacherList = $derived(app.teachers.filter((t) => !tq || t.name.includes(tq)));

	function openAdd() {
		form = { name: '', grade: 4, room: '', homeroomTeacherIds: [] };
		tq = '';
		open = true;
	}
	function openEdit(c: Classroom) {
		form = $state.snapshot(c);
		tq = '';
		open = true;
	}
	function toggle(id: string) {
		form.homeroomTeacherIds = form.homeroomTeacherIds.includes(id)
			? form.homeroomTeacherIds.filter((x) => x !== id)
			: [...form.homeroomTeacherIds, id];
	}
	async function save() {
		if (!form.name || !form.room) return app.toast('กรุณากรอกชื่อห้องและสถานที่', 'err');
		const data = $state.snapshot(form);
		const msg = data.id ? `บันทึกห้อง ${data.name} แล้ว` : `เพิ่มห้อง ${data.name} แล้ว`;
		if (await app.act(() => app.upsertClassroom(data), msg)) open = false;
	}

	let del = $state<Classroom | null>(null);
	let delOpen = $state(false);
	async function confirmDel() {
		const target = del;
		if (target && (await app.act(() => app.removeClassroom(target.id), `ลบห้อง ${target.name} แล้ว`))) delOpen = false;
	}
</script>

<PageHeader title="จัดการห้องเรียน" subtitle="เพิ่ม/ลบห้องเรียน และกำหนดครูประจำชั้นของแต่ละห้อง">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มห้องเรียน</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<div class="flex gap-1 rounded-lg bg-slate-100 p-1">
			{#each [0, 1, 2, 3, 4, 5, 6] as g}
				<button
					onclick={() => (grade = g)}
					class="rounded-md px-3 py-1 text-[13px] {grade === g ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}"
					>{g ? `ม.${g}` : 'ทั้งหมด'}</button
				>
			{/each}
		</div>
		<div class="relative w-full sm:w-64">
			<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
			<input class="input py-1.5 pl-9" placeholder="ค้นหาห้อง" bind:value={q} />
		</div>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ห้อง</th><th class="th">สถานที่</th><th class="th">ครูประจำชั้น</th><th class="th">นักเรียน</th><th class="th w-32"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each list as c (c.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td font-medium text-slate-900">{c.name}</td>
						<td class="td text-slate-600">{c.room}</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each c.homeroomTeacherIds as id}
									{@const t = app.teacher(id)}
									{#if t}<span class="chip bg-brand-50 text-brand-700 ring-brand-200">{t.name}</span>{/if}
								{:else}
									<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">ยังไม่กำหนด</span>
								{/each}
							</div>
						</td>
						<td class="td tabular-nums"><a href="/admin/rooms/{c.id}" class="text-brand-600 hover:underline">{app.studentsOf(c.id).length} คน</a></td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<a href="/admin/rooms/{c.id}" class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="จัดการรายชื่อนักเรียน" aria-label="จัดการรายชื่อนักเรียน"><Users size={16} /></a>
								<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openEdit(c)} title="แก้ไข"><Pencil size={16} /></button>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									title="ลบ"
									onclick={() => {
										del = c;
										delOpen = true;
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

<Modal bind:open title={form.id ? `แก้ไขห้อง ${form.name}` : 'เพิ่มห้องเรียน'} size="lg">
	<div class="grid gap-4 sm:grid-cols-3">
		<div><label class="label" for="n">ชื่อห้อง</label><input id="n" class="input" placeholder="เช่น ม.4/3" bind:value={form.name} /></div>
		<div>
			<label class="label" for="g">ระดับชั้น</label>
			<select id="g" class="input" bind:value={form.grade}>
				{#each [1, 2, 3, 4, 5, 6] as g}<option value={g}>ม.{g}</option>{/each}
			</select>
		</div>
		<div><label class="label" for="r">สถานที่</label><input id="r" class="input" placeholder="อาคาร / ห้อง" bind:value={form.room} /></div>
	</div>

	<div class="mt-5">
		<div class="mb-2 flex items-center justify-between">
			<p class="label mb-0">ครูประจำชั้น <span class="font-normal text-slate-400">(เลือกได้มากกว่า 1 คน · เลือกแล้ว {form.homeroomTeacherIds.length})</span></p>
		</div>
		<input class="input mb-2 py-1.5" placeholder="ค้นหาครู" bind:value={tq} />
		<ul class="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
			{#each teacherList as t (t.id)}
				{@const on = form.homeroomTeacherIds.includes(t.id)}
				<li>
					<button class="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50" onclick={() => toggle(t.id)}>
						<span class="flex size-5 items-center justify-center rounded border {on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}">
							{#if on}<Check size={14} />{/if}
						</span>
						<span class="flex-1 text-[13px] text-slate-800">{t.name}</span>
					</button>
				</li>
			{/each}
		</ul>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={delOpen} title="ลบห้องเรียน">
	<p class="text-[13px] text-slate-600">
		ต้องการลบห้อง <span class="font-medium text-slate-900">{del?.name}</span> ใช่หรือไม่? รายชื่อนักเรียน ({del ? app.studentsOf(del.id).length : 0} คน) และข้อมูลการเช็คชื่อของห้องนี้จะถูกลบด้วย
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (delOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDel}>ลบห้อง</button>
	{/snippet}
</Modal>
