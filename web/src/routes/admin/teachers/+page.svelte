<script lang="ts">
	import { app, PIN_LENGTH, type Teacher } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, KeyRound } from '@lucide/svelte';

	const homeroomsOf = (id: string) => app.classrooms.filter((c) => c.homeroomTeacherIds.includes(id));
	const digits = (v: string) => v.replace(/\D/g, '').slice(0, PIN_LENGTH);
	const pinOk = (v: string) => v.length === PIN_LENGTH;

	// ----- add / edit -----
	let open = $state(false);
	let form = $state<{ id?: string; name: string; pin: string }>({ name: '', pin: '' });
	let rooms = $state<string[]>([]);

	function openAdd() {
		form = { name: '', pin: '' };
		rooms = [];
		open = true;
	}
	function openEdit(t: Teacher) {
		form = { id: t.id, name: t.name, pin: '' };
		rooms = homeroomsOf(t.id).map((c) => c.id);
		open = true;
	}
	async function save() {
		if (!form.name.trim()) return app.toast('กรุณากรอกชื่อครู', 'err');
		if (!form.id && !pinOk(form.pin)) return app.toast(`กรุณาตั้ง PIN เป็นตัวเลข ${PIN_LENGTH} หลัก`, 'err');
		const data = { ...form, name: form.name.trim() };
		const ids = $state.snapshot(rooms);
		if (await app.act(() => app.upsertTeacher(data, ids), data.id ? 'บันทึกข้อมูลครูแล้ว' : `เพิ่มครู${data.name}แล้ว`)) open = false;
	}

	// ----- set PIN -----
	let pinTarget = $state<Teacher | null>(null);
	let pinOpen = $state(false);
	let newPin = $state('');
	function openPin(t: Teacher) {
		pinTarget = t;
		newPin = '';
		pinOpen = true;
	}
	async function savePin() {
		const t = pinTarget;
		if (!t) return;
		if (!pinOk(newPin)) return app.toast(`PIN ต้องเป็นตัวเลข ${PIN_LENGTH} หลัก`, 'err');
		if (await app.act(() => app.setPin(t.id, newPin), `ตั้ง PIN ของครู${t.name}แล้ว`)) {
			pinOpen = false;
			newPin = '';
		}
	}

	// ----- delete -----
	let del = $state<Teacher | null>(null);
	let delOpen = $state(false);
</script>

<PageHeader title="จัดการครู" subtitle="ครูเข้าสู่ระบบด้วยการเลือกชื่อ + PIN {PIN_LENGTH} หลักที่แอดมินตั้งให้ · ตั้ง PIN ใหม่เมื่อครูลืม หรือทำเครื่องหาย">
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
								<button class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" onclick={() => openPin(t)} aria-label="ตั้ง PIN" title="ตั้ง PIN"><KeyRound size={16} /></button>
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
		{#if !form.id}
			<div>
				<label class="label" for="tpin">PIN (ตัวเลข {PIN_LENGTH} หลัก)</label>
				<input id="tpin" class="input mono w-32 text-center tracking-[0.3em]" inputmode="numeric" autocomplete="off" maxlength={PIN_LENGTH} bind:value={form.pin} oninput={() => (form.pin = digits(form.pin))} />
			</div>
		{/if}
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
		{#if form.id}<p class="text-[12px] text-slate-500">เปลี่ยน PIN ได้จากปุ่มรูปกุญแจในตาราง</p>{/if}
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={pinOpen} title="ตั้ง PIN ของครู{pinTarget?.name ?? ''}">
	<div class="grid gap-4">
		<div>
			<label class="label" for="setpin">PIN ใหม่ (ตัวเลข {PIN_LENGTH} หลัก)</label>
			<input id="setpin" class="input mono w-32 text-center tracking-[0.3em]" inputmode="numeric" autocomplete="off" maxlength={PIN_LENGTH} bind:value={newPin} oninput={() => (newPin = digits(newPin))} />
		</div>
		<p class="text-[12px] text-slate-500">
			{#if pinTarget?.hasPin}PIN เดิมจะใช้ไม่ได้ และทุกเครื่องที่ครูเคยเข้าสู่ระบบไว้จะถูกออกจากระบบ · {/if}ปลดล็อกให้ด้วยถ้าครูใส่ PIN ผิดจนถูกล็อก
		</p>
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (pinOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={savePin}>บันทึก PIN</button>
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
