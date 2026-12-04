<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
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

	// the error line under a row spans every column after the line number
	const COLUMN_COUNT = { classrooms: 6, teachers: 3, subjects: 5, periods: 5 } as const;

	const visibleRows = $derived(
		(isShowingProblemsOnly ? rows.filter((row) => row.status === 'error' || row.status === 'move') : rows).slice(0, 500)
	);
</script>

<div class="flex items-center justify-between gap-3 px-5 py-3">
	<label class="flex items-center gap-2 text-small text-ink-soft">
		<Checkbox bind:checked={isShowingProblemsOnly} />
		แสดงเฉพาะแถวที่ต้องตรวจ ({importKind === 'classrooms' ? 'ผิดพลาด / ย้ายห้อง' : 'ผิดพลาด'})
	</label>
	<span class="text-small text-ink-faint">
		{rows.length} แถว{#if visibleRows.length < (isShowingProblemsOnly ? problemRowCount : rows.length)}
			· แสดง {visibleRows.length} แถวแรก
		{/if}
	</span>
</div>

<div class="max-h-[520px] overflow-auto border-t border-line">
	<Table.Root class="w-full">
		<Table.Header class="sticky top-0 bg-white">
			<Table.Row>
				<Table.Head class="w-14">แถว</Table.Head>
				<Table.Head class="w-24">สถานะ</Table.Head>
				{#if importKind === 'classrooms'}
					<Table.Head>ห้อง</Table.Head>
					<Table.Head class="whitespace-nowrap">เลขที่</Table.Head>
					<Table.Head>รหัส</Table.Head>
					<Table.Head>ชื่อ - สกุล</Table.Head>
				{:else if importKind === 'teachers'}
					<Table.Head>ชื่อ - สกุล · วิชาที่สอน</Table.Head>
				{:else if importKind === 'periods'}
					<Table.Head>คาบ</Table.Head>
					<Table.Head>เวลาเริ่ม</Table.Head>
					<Table.Head>เวลาสิ้นสุด</Table.Head>
				{:else}
					<Table.Head>ชั้น</Table.Head>
					<Table.Head>รหัสวิชา</Table.Head>
					<Table.Head>ชื่อวิชา</Table.Head>
				{/if}
			</Table.Row>
		</Table.Header>
		<Table.Body class="divide-y divide-line">
			{#each visibleRows as row, rowIndex (`${row.line}-${rowIndex}`)}
				<Table.Row class={row.status === 'error' ? 'bg-absent-50/50' : ''}>
					<Table.Cell class="mono text-ink-faint">{row.line}</Table.Cell>
					<Table.Cell>
						<Badge class={STATUS_CHIP_CLASS[row.status]}>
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
						</Badge>
					</Table.Cell>
					{#if 'subjectCodes' in row}
						<!-- one stacked cell, so the subject codes stay in view on a phone -->
						<Table.Cell>
							{row.name || '—'}
							{#if row.subjectCodes.length}<span class="mono mt-0.5 block text-small text-ink-faint">{row.subjectCodes.join(' ')}</span>{/if}
						</Table.Cell>
					{:else if 'firstName' in row}
						<Table.Cell class="whitespace-nowrap">{row.roomName || '—'}</Table.Cell>
						<Table.Cell class="mono">{row.number}</Table.Cell>
						<Table.Cell class="mono">{row.code || '—'}</Table.Cell>
						<Table.Cell class="min-w-48">{row.prefix}{row.firstName} {row.lastName}</Table.Cell>
					{:else if 'start' in row}
						<Table.Cell class="mono">{Number.isNaN(row.number) ? '—' : formatPeriodLabel(row.number)}</Table.Cell>
						<Table.Cell class="mono">{row.start || '—'}</Table.Cell>
						<Table.Cell class="mono">{row.end || '—'}</Table.Cell>
					{:else}
						<Table.Cell>{row.grade ? `ม.${row.grade}` : '—'}</Table.Cell>
						<Table.Cell class="mono">{row.code || '—'}</Table.Cell>
						<Table.Cell>{row.name || '—'}</Table.Cell>
					{/if}
				</Table.Row>
				{#if row.errors.length}
					<Table.Row class="bg-absent-50/50">
						<Table.Cell variant="plain"></Table.Cell>
						<Table.Cell variant="plain" colspan={COLUMN_COUNT[importKind] - 1} class="px-4 pb-2.5 text-small text-absent-ink">
							{row.errors.join(' · ')}
						</Table.Cell>
					</Table.Row>
				{/if}
			{/each}
		</Table.Body>
	</Table.Root>
</div>
