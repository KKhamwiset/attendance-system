<script lang="ts">
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { Period } from '#lib/types.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { HOMEROOM_PERIOD, formatPeriodLabel, formatPeriodShortLabel, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { Plus, Pencil, Trash2, Clock, FileSpreadsheet } from '@lucide/svelte';

	const toMinutes = (time: string) => {
		const [hours, minutes] = time.split(':').map(Number);
		return hours! * 60 + minutes!;
	};
	const sortedPeriods = $derived([...academicStore.periods].sort((first, second) => first.start.localeCompare(second.start)));
	const hasHomeroom = $derived(academicStore.periods.some((period) => isHomeroomPeriod(period.number)));
	const nextFreeNumber = $derived(Math.max(0, ...academicStore.periods.map((period) => period.number)) + 1);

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
	function openAddHomeroom() {
		periodForm = { number: HOMEROOM_PERIOD, start: '08:00', end: '08:30' };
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
		const label = formatPeriodLabel(periodForm.number);
		if (!isEditing && academicStore.periods.some((period) => period.number === periodForm.number)) {
			return (formError = `มี${label}อยู่แล้ว`);
		}
		if (!periodForm.start || !periodForm.end) {
			return (formError = 'กรุณาใส่เวลาเริ่มและเวลาสิ้นสุด');
		}
		if (periodForm.start >= periodForm.end) {
			return (formError = 'เวลาเริ่มต้องก่อนเวลาสิ้นสุด');
		}
		const period = $state.snapshot(periodForm);
		const successMessage = isEditing ? `บันทึกเวลา${label}แล้ว` : `เพิ่ม${label}แล้ว`;
		if (await toastStore.runAction(() => academicStore.savePeriod(period), successMessage)) {
			isPeriodModalOpen = false;
		}
	}

	// ----- delete -----
	let periodToDelete = $state<Period | null>(null);
	let isDeleteModalOpen = $state(false);
	async function confirmDeletePeriod() {
		const period = periodToDelete;
		if (!period) {
			return;
		}
		const label = formatPeriodLabel(period.number);
		if (await toastStore.runAction(() => academicStore.deletePeriod(period.number), `ลบ${label}แล้ว`, `กำลังลบ${label}...`)) {
			isDeleteModalOpen = false;
		}
	}
</script>

<PageHeader title="คาบเรียน" subtitle="เวลาเริ่ม–สิ้นสุดของแต่ละคาบ (รวมคาบโฮมรูม) ใช้เหมือนกันทุกวัน · ครูจะเห็นคาบเหล่านี้ตอนเช็คชื่อ">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import?type=periods"><FileSpreadsheet size={18} />นำเข้าจาก Excel</Button>
		{#if !hasHomeroom}
			<Button variant="outline" onclick={openAddHomeroom}><Plus size={18} />เพิ่มโฮมรูม</Button>
		{/if}
		<Button onclick={openAddPeriod}><Plus size={18} />เพิ่มคาบ</Button>
	{/snippet}
</PageHeader>

<div class="card overflow-hidden">
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th w-28 max-sm:w-auto">คาบ</th><th class="th">เวลา</th><th class="th whitespace-nowrap max-sm:hidden">ความยาว</th><th class="th text-right">จัดการ</th></tr>
			</thead>
			<tbody>
				{#each sortedPeriods as period, index (period.number)}
					{@const previous = sortedPeriods[index - 1]}
					{@const breakMinutes = previous ? toMinutes(period.start) - toMinutes(previous.end) : 0}
					{@const periodLabel = formatPeriodLabel(period.number)}
					{#if breakMinutes > 0}
						<tr class="bg-page/70">
							<td></td>
							<td colspan="3" class="px-4 py-2 max-sm:pl-0 text-small text-ink-faint">พัก {breakMinutes} นาที · {previous!.end}–{period.start}</td>
						</tr>
					{/if}
					<tr class="border-t border-line hover:bg-page/60">
						<td class="td">
							<div class="flex items-center gap-2.5">
								<span
									class="inline-flex size-10 shrink-0 items-center justify-center rounded-lg font-display font-semibold {isHomeroomPeriod(period.number)
										? 'bg-mark-50 text-small text-mark-700 ring-1 ring-mark-300'
										: 'bg-brand-50 text-title text-brand-700'}"
									>{formatPeriodShortLabel(period.number)}</span
								>
								{#if isHomeroomPeriod(period.number)}
									<span class="text-body font-medium whitespace-nowrap text-ink max-sm:hidden">โฮมรูม</span>
								{/if}
							</div>
						</td>
						<td class="td">
							<span class="mono text-lead font-medium whitespace-nowrap text-ink max-sm:text-body"
								>{period.start}<span class="max-sm:hidden">&nbsp;</span>–<span class="max-sm:hidden">&nbsp;</span>{period.end}</span
							>
							<span class="block text-caption text-ink-faint sm:hidden">
								{#if isHomeroomPeriod(period.number)}โฮมรูม · {/if}{toMinutes(period.end) - toMinutes(period.start)} นาที
							</span>
						</td>
						<td class="td whitespace-nowrap text-ink-soft max-sm:hidden">{toMinutes(period.end) - toMinutes(period.start)} นาที</td>
						<td class="td">
							<div class="flex justify-end gap-1.5">
								<Button
									variant="row"
									onclick={() => openEditPeriod(period)}
									aria-label="แก้ไข{periodLabel}"
								>
									<Pencil size={15} /><span class="row-label">แก้ไข</span>
								</Button>
								<Button
									variant="row-destructive"
									aria-label="ลบ{periodLabel}"
									onclick={() => {
										periodToDelete = period;
										isDeleteModalOpen = true;
									}}
								>
									<Trash2 size={15} /><span class="row-label">ลบ</span>
								</Button>
							</div>
						</td>
					</tr>
				{:else}
					<tr>
						<td colspan="4" class="px-4 py-14 text-center">
							<Clock size={28} class="mx-auto mb-2 text-ink-faint" />
							<p class="text-lead text-ink-soft">ยังไม่มีคาบเรียน — ครูจะเช็คชื่อไม่ได้จนกว่าจะเพิ่มคาบ</p>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<Modal bind:open={isPeriodModalOpen} title={isEditing ? `แก้ไขเวลา${formatPeriodLabel(periodForm.number)}` : isHomeroomPeriod(periodForm.number) ? 'เพิ่มโฮมรูม' : 'เพิ่มคาบ'}>
	<div class="grid gap-4 sm:grid-cols-3">
		<div>
			<label class="label" for="period-number">คาบที่</label>
			<Input id="period-number" type="number" min="0" max="20" disabled={isEditing} bind:value={periodForm.number} />
			{#if !isEditing}
				<p class="mt-1 text-micro text-ink-faint">0 = โฮมรูม · 1–20 = คาบเรียน</p>
			{/if}
		</div>
		<div>
			<label class="label" for="period-start">เวลาเริ่ม</label>
			<Input id="period-start" class="mono" type="time" bind:value={periodForm.start} />
		</div>
		<div>
			<label class="label" for="period-end">เวลาสิ้นสุด</label>
			<Input id="period-end" class="mono" type="time" bind:value={periodForm.end} />
		</div>
	</div>
	{#if formError}<p class="mt-4 rounded-lg bg-absent-50 px-3 py-2 text-body text-absent-ink" role="alert">{formError}</p>{/if}
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isPeriodModalOpen = false)}>ยกเลิก</Button>
		<Button onclick={savePeriod}>บันทึก</Button>
	{/snippet}
</Modal>

<Modal bind:open={isDeleteModalOpen} title="ลบ{periodToDelete ? formatPeriodLabel(periodToDelete.number) : ''}">
	<p class="text-body text-ink-soft">
		ลบ{periodToDelete ? formatPeriodLabel(periodToDelete.number) : ''} ({periodToDelete?.start}–{periodToDelete?.end}) ออกจากตารางเวลา? ครูจะเลือกคาบนี้ไม่ได้อีก แต่การเช็คชื่อที่บันทึกไว้แล้วยังอยู่ครบ
	</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteModalOpen = false)}>ยกเลิก</Button>
		<Button variant="destructive" onclick={confirmDeletePeriod}>ลบคาบ</Button>
	{/snippet}
</Modal>
