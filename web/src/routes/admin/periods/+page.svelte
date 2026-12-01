<script lang="ts">
	import { app, type Period } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { Plus, Pencil, Trash2, Clock, FileSpreadsheet } from '@lucide/svelte';

	const toMinutes = (time: string) => {
		const [hours, minutes] = time.split(':').map(Number);
		return hours! * 60 + minutes!;
	};
	const sortedPeriods = $derived([...app.periods].sort((first, second) => first.start.localeCompare(second.start)));
	const nextFreeNumber = $derived(Math.max(0, ...app.periods.map((period) => period.number)) + 1);

	// ----- add / edit -----
	let isPeriodModalOpen = $state(false);
	let isEditing = $state(false);
	let periodForm = $state<Period>({ number: 1, start: '08:00', end: '08:50' });
	let formError = $state('');

	function openAddPeriod() {
		const lastPeriod = sortedPeriods.at(-1);
		const start = lastPeriod?.end ?? '08:00';
		const endMinutes = toMinutes(start) + 50;
		const end = `${String(Math.floor(endMinutes / 60) % 24).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
		periodForm = { number: nextFreeNumber, start, end };
		isEditing = false;
		formError = '';
		isPeriodModalOpen = true;
	}
	function openEditPeriod(period: Period) {
		periodForm = { ...period };
		isEditing = true;
		formError = '';
		isPeriodModalOpen = true;
	}
	async function savePeriod() {
		formError = '';
		if (!isEditing && app.periods.some((period) => period.number === periodForm.number)) return (formError = `มีคาบ ${periodForm.number} อยู่แล้ว`);
		if (!periodForm.start || !periodForm.end) return (formError = 'กรุณาใส่เวลาเริ่มและเวลาสิ้นสุด');
		if (periodForm.start >= periodForm.end) return (formError = 'เวลาเริ่มต้องก่อนเวลาสิ้นสุด');
		const period = $state.snapshot(periodForm);
		const successMessage = isEditing ? `บันทึกเวลาคาบ ${period.number} แล้ว` : `เพิ่มคาบ ${period.number} แล้ว`;
		if (await app.runAction(() => app.savePeriod(period), successMessage)) isPeriodModalOpen = false;
	}

	// ----- delete -----
	let periodToDelete = $state<Period | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeletePeriod() {
		const period = periodToDelete;
		if (period && (await app.runAction(() => app.deletePeriod(period.number), `ลบคาบ ${period.number} แล้ว`))) isDeleteModalOpen = false;
	}
</script>

<PageHeader title="คาบเรียน" subtitle="เวลาเริ่ม–สิ้นสุดของแต่ละคาบ ใช้เหมือนกันทุกวัน · ครูจะเห็นคาบเหล่านี้ตอนเช็คชื่อ">
	{#snippet actions()}
		<a href="/admin/import?type=periods" class="btn-ghost"><FileSpreadsheet size={18} />นำเข้าจาก Excel</a>
		<button class="btn-primary" onclick={openAddPeriod}><Plus size={18} />เพิ่มคาบ</button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th w-24">คาบ</th><th class="th">เวลา</th><th class="th">ความยาว</th><th class="th w-28"></th></tr>
			</thead>
			<tbody>
				{#each sortedPeriods as period, index (period.number)}
					{@const previous = sortedPeriods[index - 1]}
					{@const breakMinutes = previous ? toMinutes(period.start) - toMinutes(previous.end) : 0}
					{#if breakMinutes > 0}
						<tr class="bg-page/70">
							<td></td>
							<td colspan="3" class="px-4 py-2 text-[14px] text-ink-faint">พัก {breakMinutes} นาที · {previous!.end}–{period.start}</td>
						</tr>
					{/if}
					<tr class="border-t border-line hover:bg-page/60">
						<td class="td">
							<span class="inline-flex size-10 items-center justify-center rounded-lg bg-brand-50 font-display text-[18px] font-semibold text-brand-700"
								>{period.number}</span
							>
						</td>
						<td class="td">
							<span class="mono text-[17px] font-medium text-ink">{period.start} – {period.end}</span>
						</td>
						<td class="td text-ink-soft">{toMinutes(period.end) - toMinutes(period.start)} นาที</td>
						<td class="td">
							<div class="flex justify-end gap-1">
								<button
									class="rounded-lg p-2.5 text-ink-faint hover:bg-page hover:text-ink"
									onclick={() => openEditPeriod(period)}
									aria-label="แก้ไขคาบ {period.number}"
									title="แก้ไข"><Pencil size={19} /></button
								>
								<button
									class="rounded-lg p-2.5 text-ink-faint hover:bg-rose-50 hover:text-rose-600"
									aria-label="ลบคาบ {period.number}"
									title="ลบ"
									onclick={() => {
										periodToDelete = period;
										isDeleteModalOpen = true;
									}}><Trash2 size={19} /></button
								>
							</div>
						</td>
					</tr>
				{:else}
					<tr>
						<td colspan="4" class="px-4 py-14 text-center">
							<Clock size={28} class="mx-auto mb-2 text-ink-faint" />
							<p class="text-[16px] text-ink-soft">ยังไม่มีคาบเรียน — ครูจะเช็คชื่อไม่ได้จนกว่าจะเพิ่มคาบ</p>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isPeriodModalOpen} title={isEditing ? `แก้ไขเวลาคาบ ${periodForm.number}` : 'เพิ่มคาบ'}>
	<div class="grid gap-4 sm:grid-cols-3">
		<div>
			<label class="label" for="period-number">คาบที่</label>
			<input id="period-number" class="input" type="number" min="1" max="20" disabled={isEditing} bind:value={periodForm.number} />
		</div>
		<div>
			<label class="label" for="period-start">เวลาเริ่ม</label>
			<input id="period-start" class="input mono" type="time" bind:value={periodForm.start} />
		</div>
		<div>
			<label class="label" for="period-end">เวลาสิ้นสุด</label>
			<input id="period-end" class="input mono" type="time" bind:value={periodForm.end} />
		</div>
	</div>
	{#if formError}<p class="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-[15px] text-rose-700" role="alert">{formError}</p>{/if}
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isPeriodModalOpen = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={savePeriod}>บันทึก</button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบคาบ {periodToDelete?.number ?? ''}">
	<p class="text-[15px] text-ink-soft">
		ลบคาบ {periodToDelete?.number} ({periodToDelete?.start}–{periodToDelete?.end}) ออกจากตารางเวลา? ครูจะเลือกคาบนี้ไม่ได้อีก แต่การเช็คชื่อที่บันทึกไว้แล้วยังอยู่ครบ
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmDeletePeriod}>ลบคาบ</button>
	{/snippet}
</Modal>
