<script lang="ts">
	import { app, type Teacher } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2 } from '@lucide/svelte';

	const homeroomsOf = (id: string) => app.classrooms.filter((c) => c.homeroomTeacherIds.includes(id));

	let open = $state(false);
	let form = $state<Omit<Teacher, 'id'> & { id?: string; password?: string }>({ name: '', email: '', password: '' });
	let rooms = $state<string[]>([]);

	function openAdd() {
		form = { name: '', email: '', password: '' };
		rooms = [];
		open = true;
	}
	function openEdit(t: Teacher) {
		form = { ...$state.snapshot(t), password: '' };
		rooms = homeroomsOf(t.id).map((c) => c.id);
		open = true;
	}
	async function save() {
		if (!form.name || !form.email) return app.toast('กรุณากรอกชื่อและอีเมล', 'err');
		if (!form.id && (form.password?.length ?? 0) < 6) return app.toast('กรุณาตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร', 'err');
		const data = $state.snapshot(form);
		const ids = $state.snapshot(rooms);
		if (await app.act(() => app.upsertTeacher(data, ids), data.id ? 'บันทึกข้อมูลครูแล้ว' : 'เพิ่มครูแล้ว')) open = false;
	}

	let del = $state<Teacher | null>(null);
	let delOpen = $state(false);
</script>

<PageHeader title="จัดการครู" subtitle="บัญชีครูสำหรับเข้าสู่ระบบ และห้องที่เป็นครูประจำชั้น">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มครู</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ครู</th><th class="th">อีเมล (ใช้เข้าสู่ระบบ)</th><th class="th">ครูประจำชั้น</th><th class="th w-24"></th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each app.teachers as t (t.id)}
					<tr class="hover:bg-slate-50/70">
						<td class="td">
							<div class="flex items-center gap-3">
								<div class="flex size-9 items-center justify-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-700">{t.name.slice(0, 1)}</div>
								<span class="font-medium text-slate-900">{t.name}</span>
							</div>
						</td>
						<td class="td text-[13px] text-slate-600">{t.email}</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each homeroomsOf(t.id) as c}<span class="chip bg-slate-50 text-slate-700 ring-slate-200">{c.name}</span>{:else}<span class="text-[12px] text-slate-400">—</span>{/each}
							</div>
						</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openEdit(t)} aria-label="แก้ไข"><Pencil size={16} /></button>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบ"
									onclick={() => {
										del = t;
										delOpen = true;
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

<Modal bind:open title={form.id ? 'แก้ไขข้อมูลครู' : 'เพิ่มครู'}>
	<div class="grid gap-4">
		<div><label class="label" for="tn">ชื่อ - สกุล</label><input id="tn" class="input" bind:value={form.name} /></div>
		<div><label class="label" for="te">อีเมล (ใช้เข้าสู่ระบบ)</label><input id="te" class="input" type="email" bind:value={form.email} /></div>
		<div>
			<label class="label" for="tpw">{form.id ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่านเริ่มต้น'}</label>
			<input id="tpw" class="input" type="password" autocomplete="new-password" bind:value={form.password} placeholder="อย่างน้อย 6 ตัวอักษร" />
		</div>
		<div>
			<p class="label">ครูประจำชั้นห้อง</p>
			<div class="flex flex-wrap gap-2">
				{#each app.classrooms as c}
					{@const on = rooms.includes(c.id)}
					<button
						type="button"
						aria-pressed={on}
						onclick={() => (rooms = on ? rooms.filter((x) => x !== c.id) : [...rooms, c.id])}
						class="rounded-md border px-3 py-1 text-[13px] {on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line text-slate-600 hover:bg-slate-50'}">{c.name}</button
					>
				{/each}
			</div>
		</div>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={delOpen} title="ลบครูออกจากระบบ">
	<p class="text-[13px] text-slate-600">ต้องการลบ <span class="font-medium text-slate-900">{del?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูประจำชั้นทุกห้อง</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (delOpen = false)}>ยกเลิก</button>
		<button
			class="btn-danger"
			onclick={async () => {
				const target = del;
				if (target && (await app.act(() => app.removeTeacher(target.id), 'ลบครูแล้ว'))) delOpen = false;
			}}>ลบ</button
		>
	{/snippet}
</Modal>
