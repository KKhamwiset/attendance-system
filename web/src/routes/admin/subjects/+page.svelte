<script lang="ts">
	import { app, type Subject } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2 } from '@lucide/svelte';

	const GRADES = [1, 2, 3, 4, 5, 6];
	// Start on the first grade that has rooms, so the admin lands on a list that's in use.
	let grade = $state(GRADES.find((g) => app.classrooms.some((c) => c.grade === g)) ?? 1);
	const list = $derived(app.subjectsOf(grade));
	const roomsIn = (g: number) => app.classrooms.filter((c) => c.grade === g).map((c) => c.name);

	let open = $state(false);
	let form = $state<{ id?: string; code: string; name: string }>({ code: '', name: '' });
	function openAdd() {
		form = { code: '', name: '' };
		open = true;
	}
	function openEdit(s: Subject) {
		form = { id: s.id, code: s.code, name: s.name };
		open = true;
	}
	async function save() {
		if (!form.code.trim() || !form.name.trim()) return app.toast('กรุณากรอกรหัสวิชาและชื่อวิชา', 'err');
		const data = { ...form, grade };
		if (await app.act(() => app.upsertSubject(data), data.id ? 'บันทึกรายวิชาแล้ว' : `เพิ่มวิชาใน ม.${grade} แล้ว`)) open = false;
	}

	let del = $state<Subject | null>(null);
	let delOpen = $state(false);
</script>

<PageHeader title="จัดการรายวิชา" subtitle="รายวิชาของแต่ละระดับชั้น — ครูจะเห็นเป็นตัวเลือกตอนกรอกรหัสวิชาในหน้าเช็คชื่อ">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มวิชาใน ม.{grade}</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
		<div class="flex gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="ระดับชั้น">
			{#each GRADES as g}
				<button
					role="tab"
					aria-selected={grade === g}
					onclick={() => (grade = g)}
					class="rounded-md px-3 py-1 text-[13px] {grade === g ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}"
				>
					ม.{g}<span class="ml-1 text-[11px] text-slate-400">{app.subjectsOf(g).length}</span>
				</button>
			{/each}
		</div>
		<p class="px-1 text-[12px] text-slate-500">ห้องในระดับนี้: {roomsIn(grade).join(', ') || '—'}</p>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th w-40">รหัสวิชา</th><th class="th">ชื่อวิชา</th><th class="th w-24"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each list as s (s.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td mono font-medium text-slate-800">{s.code}</td>
						<td class="td text-slate-700">{s.name}</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openEdit(s)} aria-label="แก้ไข" title="แก้ไข"><Pencil size={16} /></button>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบ"
									title="ลบ"
									onclick={() => {
										del = s;
										delOpen = true;
									}}><Trash2 size={16} /></button
								>
							</div>
						</td>
					</tr>
				{:else}
					<tr><td colspan="3" class="px-4 py-10 text-center text-[13px] text-slate-500">ยังไม่มีรายวิชาของ ม.{grade}</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open title={form.id ? 'แก้ไขรายวิชา' : `เพิ่มวิชาใน ม.${grade}`}>
	<div class="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
		<div><label class="label" for="sc">รหัสวิชา</label><input id="sc" class="input mono uppercase" placeholder="เช่น ค21101" maxlength="20" bind:value={form.code} /></div>
		<div><label class="label" for="sn">ชื่อวิชา</label><input id="sn" class="input" placeholder="เช่น คณิตศาสตร์พื้นฐาน 1" bind:value={form.name} /></div>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={delOpen} title="ลบรายวิชา">
	<p class="text-[13px] text-slate-600">
		ลบ <span class="mono font-medium text-slate-900">{del?.code}</span> {del?.name} ออกจากรายวิชาของ ม.{grade}? การเช็คชื่อที่บันทึกด้วยรหัสนี้ไว้แล้วยังอยู่ครบ
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (delOpen = false)}>ยกเลิก</button>
		<button
			class="btn-danger"
			onclick={async () => {
				const target = del;
				if (target && (await app.act(() => app.removeSubject(target.id), 'ลบรายวิชาแล้ว'))) delOpen = false;
			}}>ลบ</button
		>
	{/snippet}
</Modal>
