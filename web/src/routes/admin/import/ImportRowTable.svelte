<script lang="ts">
	import { ArrowRightLeft, Check, CircleAlert, Plus } from '@lucide/svelte';
	import { formatPeriodLabel } from '#lib/utils/attendance.js';
	import { STATUS_CHIP_CLASS, STATUS_LABEL, type ImportKind, type PreviewRow } from './import-shared.js';

	let {
		importKind,
		rows,
		isShowingProblemsOnly = $bindable(),
		problemRowCount
	}: {
		importKind: ImportKind;
		rows: PreviewRow[];
		isShowingProblemsOnly: boolean;
		problemRowCount: number;
	} = $props();

	const visibleRows = $derived(
		(isShowingProblemsOnly ? rows.filter((row) => row.status === 'error' || row.status === 'move') : rows).slice(0, 500)
	);
</script>

<div class="flex items-center justify-between gap-3 px-5 py-3">
	<label class="flex items-center gap-2 text-small text-ink-soft">
		<input type="checkbox" bind:checked={isShowingProblemsOnly} class="size-4 accent-brand-600" />
		แสดงเฉพาะแถวที่ต้องตรวจ (ผิดพลาด / ย้ายห้อง)
	</label>
	<span class="text-small text-ink-faint">
		{rows.length} แถว{#if visibleRows.length < (isShowingProblemsOnly ? problemRowCount : rows.length)}
			· แสดง {visibleRows.length} แถวแรก
		{/if}
	</span>
</div>

<div class="max-h-[520px] overflow-auto border-t border-line">
	<table class="w-full">
		<thead class="sticky top-0 bg-white">
			<tr>
				<th class="th w-14">แถว</th>
				<th class="th w-24">สถานะ</th>
				{#if importKind === 'classrooms'}
					<th class="th">ห้อง</th>
					<th class="th whitespace-nowrap">เลขที่</th>
					<th class="th">รหัส</th>
					<th class="th">ชื่อ - สกุล</th>
				{:else if importKind === 'teachers'}
					<th class="th">ชื่อ - สกุล</th>
					<th class="th">วิชาที่สอน</th>
				{:else if importKind === 'periods'}
					<th class="th">คาบ</th>
					<th class="th">เวลาเริ่ม</th>
					<th class="th">เวลาสิ้นสุด</th>
				{:else}
					<th class="th">ชั้น</th>
					<th class="th">รหัสวิชา</th>
					<th class="th">ชื่อวิชา</th>
				{/if}
			</tr>
		</thead>
		<tbody class="divide-y divide-line">
			{#each visibleRows as row, rowIndex (`${row.line}-${rowIndex}`)}
				<tr class={row.status === 'error' ? 'bg-absent-50/50' : ''}>
					<td class="td mono text-ink-faint">{row.line}</td>
					<td class="td">
						<span class="chip {STATUS_CHIP_CLASS[row.status]}">
							{#if row.status === 'new'}
								<Plus size={13} class="shrink-0 text-present" />
							{:else if row.status === 'update'}
								<Check size={13} class="shrink-0 text-ink-faint" />
							{:else if row.status === 'move'}
								<ArrowRightLeft size={13} class="shrink-0 text-late" />
							{:else}
								<CircleAlert size={13} class="shrink-0 text-absent" />
							{/if}
							{STATUS_LABEL[row.status]}
						</span>
					</td>
					{#if 'subjectCodes' in row}
						<td class="td min-w-48">{row.name || '—'}</td>
						<td class="td mono">{row.subjectCodes.join(' ') || '—'}</td>
					{:else if 'firstName' in row}
						<td class="td whitespace-nowrap">{row.roomName || '—'}</td>
						<td class="td mono">{row.number}</td>
						<td class="td mono">{row.code || '—'}</td>
						<td class="td min-w-48">{row.prefix}{row.firstName} {row.lastName}</td>
					{:else if 'start' in row}
						<td class="td mono">{Number.isNaN(row.number) ? '—' : formatPeriodLabel(row.number)}</td>
						<td class="td mono">{row.start || '—'}</td>
						<td class="td mono">{row.end || '—'}</td>
					{:else}
						<td class="td">{row.grade ? `ม.${row.grade}` : '—'}</td>
						<td class="td mono">{row.code || '—'}</td>
						<td class="td">{row.name || '—'}</td>
					{/if}
				</tr>
				{#if row.errors.length}
					<tr class="bg-absent-50/50">
						<td></td>
						<td colspan="5" class="px-4 pb-2.5 text-small text-absent-ink">
							{row.errors.join(' · ')}
						</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>
