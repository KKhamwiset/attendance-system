<script lang="ts">
	import { app, type Teacher } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, Search, Mail, Phone } from '@lucide/svelte';

	let q = $state('');
	const list = $derived(app.teachers.filter((t) => !q || t.name.includes(q) || t.subject.includes(q) || t.email.includes(q)));
	const homeroomsOf = (id: string) => app.classrooms.filter((c) => c.homeroomTeacherIds.includes(id));

	let open = $state(false);
	let form = $state<Omit<Teacher, 'id'> & { id?: string; password?: string }>({ name: '', email: '', subject: '', phone: '', password: '' });
	let rooms = $state<string[]>([]);

	function openAdd() {
		form = { name: '', email: '', subject: '', phone: '', password: '' };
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

<PageHeader title="จัดการครู" subtitle="รายชื่อครูในระบบและห้องที่เป็นครูประจำชั้น">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มครู</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="flex items-center justify-between gap-3 border-b border-slate-100 p-3">
		<p class="px-1 text-sm text-slate-500">ทั้งหมด <span class="font-semibold text-slate-900">{app.teachers.length}</span> คน</p>
		<div class="relative w-full sm:w-72">
			<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
			<input class="input py-1.5 pl-9" placeholder="ค้นหาชื่อ วิชา หรืออีเมล" bind:value={q} />
		</div>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead class="bg-slate-50">
				<tr><th class="th">ครู</th><th class="th">กลุ่มสาระ</th><th class="th">ติดต่อ</th><th class="th">ครูประจำชั้น</th><th class="th w-24"></th></tr>
			</thead>
			<tbody class="divide-y divide-slate-100">
				{#each list as t (t.id)}
					<tr class="hover:bg-slate-50/60">
						<td class="td">
							<div class="flex items-center gap-3">
								<div class="flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">{t.name.slice(0, 1)}</div>
								<span class="font-medium text-slate-900">{t.name}</span>
							</div>
						</td>
						<td class="td text-slate-600">{t.subject}</td>
						<td class="td text-xs text-slate-500">
							<p class="flex items-center gap-1.5"><Mail size={13} />{t.email}</p>
							<p class="mt-0.5 flex items-center gap-1.5"><Phone size={13} />{t.phone}</p>
						</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each homeroomsOf(t.id) as c}<span class="chip bg-slate-50 text-slate-700 ring-slate-200">{c.name}</span>{:else}<span class="text-xs text-slate-400">—</span>{/each}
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
	<div class="grid grid-cols-2 gap-4">
		<div class="col-span-2"><label class="label" for="tn">ชื่อ - สกุล</label><input id="tn" class="input" bind:value={form.name} /></div>
		<div><label class="label" for="ts">กลุ่มสาระ / วิชา</label><input id="ts" class="input" bind:value={form.subject} /></div>
		<div><label class="label" for="tp">เบอร์โทร</label><input id="tp" class="input" bind:value={form.phone} /></div>
		<div class="col-span-2"><label class="label" for="te">อีเมล (ใช้เข้าสู่ระบบ)</label><input id="te" class="input" type="email" bind:value={form.email} /></div>
		<div class="col-span-2">
			<label class="label" for="tpw">{form.id ? 'รหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่านเริ่มต้น'}</label>
			<input id="tpw" class="input" type="password" autocomplete="new-password" bind:value={form.password} placeholder="อย่างน้อย 6 ตัวอักษร" />
		</div>
		<div class="col-span-2">
			<p class="label">ครูประจำชั้นห้อง</p>
			<div class="flex flex-wrap gap-2">
				{#each app.classrooms as c}
					{@const on = rooms.includes(c.id)}
					<button
						onclick={() => (rooms = on ? rooms.filter((x) => x !== c.id) : [...rooms, c.id])}
						class="rounded-md border px-3 py-1 text-sm {on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}">{c.name}</button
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
	<p class="text-sm text-slate-600">ต้องการลบ <span class="font-medium text-slate-900">{del?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูประจำชั้นทุกห้อง</p>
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
