<script lang="ts">
	import { app, type Teacher } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, KeyRound } from '@lucide/svelte';

	const homeroomsOf = (id: string) => app.classrooms.filter((c) => c.homeroomTeacherIds.includes(id));

	// ----- add / edit -----
	let open = $state(false);
	let form = $state<{ id?: string; name: string }>({ name: '' });
	let rooms = $state<string[]>([]);

	function openAdd() {
		form = { name: '' };
		rooms = [];
		open = true;
	}
	function openEdit(t: Teacher) {
		form = { id: t.id, name: t.name };
		rooms = homeroomsOf(t.id).map((c) => c.id);
		open = true;
	}
	async function save() {
		if (!form.name.trim()) return app.toast('กรุณากรอกชื่อครู', 'err');
		const data = { ...form, name: form.name.trim() };
		const ids = $state.snapshot(rooms);
		let pin: string | undefined;
		if (await app.act(async () => (pin = await app.upsertTeacher(data, ids)), data.id ? 'บันทึกข้อมูลครูแล้ว' : 'เพิ่มครูแล้ว')) {
			open = false;
			if (pin) showPin(data.name, pin);
		}
	}

	// ----- reset PIN -----
	let resetTarget = $state<Teacher | null>(null);
	let resetOpen = $state(false);
	async function confirmReset() {
		const t = resetTarget;
		if (!t) return;
		let pin = '';
		if (await app.act(async () => (pin = await app.resetPin(t.id)), `รีเซ็ต PIN ของครู${t.name}แล้ว`)) {
			resetOpen = false;
			showPin(t.name, pin);
		}
	}

	// ----- one-time PIN display -----
	let shown = $state<{ name: string; pin: string } | null>(null);
	let shownOpen = $state(false);
	function showPin(name: string, pin: string) {
		shown = { name, pin };
		shownOpen = true;
	}
	$effect(() => {
		if (!shownOpen) shown = null; // forget the PIN once the dialog closes
	});

	// ----- delete -----
	let del = $state<Teacher | null>(null);
	let delOpen = $state(false);
</script>

<PageHeader title="จัดการครู" subtitle="ครูเข้าสู่ระบบด้วยการเลือกชื่อ + PIN 6 หลัก · รีเซ็ต PIN เมื่อครูลืม หรือทำเครื่องหาย">
	{#snippet actions()}
		<button class="btn-primary" onclick={openAdd}><Plus size={16} />เพิ่มครู</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ครู</th><th class="th">PIN</th><th class="th">ครูประจำชั้น</th><th class="th w-32"></th></tr>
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
						<td class="td">
							{#if !t.hasPin}
								<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">ยังไม่มี PIN</span>
							{:else if t.locked}
								<span class="chip bg-rose-50 text-rose-700 ring-rose-200">ถูกล็อก (ใส่ PIN ผิด)</span>
							{:else}
								<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200">ตั้งแล้ว</span>
							{/if}
						</td>
						<td class="td">
							<div class="flex flex-wrap gap-1.5">
								{#each homeroomsOf(t.id) as c}<span class="chip bg-slate-50 text-slate-700 ring-slate-200">{c.name}</span>{:else}<span class="text-[12px] text-slate-400">—</span>{/each}
							</div>
						</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
									onclick={() => {
										resetTarget = t;
										resetOpen = true;
									}}
									aria-label="รีเซ็ต PIN"
									title={t.hasPin ? 'รีเซ็ต PIN' : 'ตั้ง PIN'}><KeyRound size={16} /></button
								>
								<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openEdit(t)} aria-label="แก้ไข" title="แก้ไข"><Pencil size={16} /></button>
								<button
									class="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบ"
									title="ลบ"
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
		<div><label class="label" for="tn">ชื่อ - สกุล (แสดงในหน้าเข้าสู่ระบบ)</label><input id="tn" class="input" bind:value={form.name} /></div>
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
		{#if !form.id}<p class="text-[12px] text-slate-500">ระบบจะสร้าง PIN 6 หลักให้หลังบันทึก และแสดงให้เห็นครั้งเดียว</p>{/if}
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={resetOpen} title={resetTarget?.hasPin ? 'รีเซ็ต PIN' : 'ตั้ง PIN'}>
	<p class="text-[13px] text-slate-600">
		สร้าง PIN ใหม่ให้ <span class="font-medium text-slate-900">ครู{resetTarget?.name}</span>?
		{#if resetTarget?.hasPin}PIN เดิมจะใช้ไม่ได้ และ<span class="font-medium text-slate-900">ทุกเครื่องที่ครูเคยเข้าสู่ระบบไว้จะถูกออกจากระบบ</span>{/if}
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (resetOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={confirmReset}>สร้าง PIN ใหม่</button>
	{/snippet}
</Modal>

<Modal bind:open={shownOpen} title="PIN สำหรับครู{shown?.name ?? ''}">
	<p class="text-[13px] text-slate-600">ส่ง PIN นี้ให้ครูโดยตรง — <span class="font-medium text-slate-900">จะแสดงครั้งเดียว</span> ปิดหน้าต่างแล้วดูอีกไม่ได้ (ถ้าหายให้รีเซ็ตใหม่)</p>
	<p class="mono my-5 text-center text-[40px] font-semibold tracking-[0.3em] text-brand-900" aria-label="PIN">{shown?.pin}</p>
	<p class="text-[12px] text-slate-500">ครูเข้าสู่ระบบโดยเลือกชื่อตัวเอง แล้วใส่ PIN นี้ · เปลี่ยน PIN เองได้ภายหลังจากเมนูด้านล่างซ้าย</p>
	{#snippet footer()}
		<button class="btn-primary" onclick={() => (shownOpen = false)}>จดแล้ว ปิด</button>
	{/snippet}
</Modal>

<Modal bind:open={delOpen} title="ลบครูออกจากระบบ">
	<p class="text-[13px] text-slate-600">ต้องการลบ <span class="font-medium text-slate-900">{del?.name}</span> ใช่หรือไม่? ครูจะถูกถอดออกจากการเป็นครูประจำชั้นทุกห้อง (ประวัติการเช็คชื่อยังอยู่)</p>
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
