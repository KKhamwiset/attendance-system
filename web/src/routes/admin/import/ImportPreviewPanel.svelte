<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { ArrowRightLeft, Check, CircleAlert, LoaderCircle, Plus, Upload } from '@lucide/svelte';
	import ImportRoomPreview from './ImportRoomPreview.svelte';
	import ImportRowTable from './ImportRowTable.svelte';
	import ImportSkippedReport from './ImportSkippedReport.svelte';
	import {
		STATUS_CHIP_CLASS,
		type ImportKind,
		type ImportResultSummary,
		type ParsedClassroomSheet,
		type PreviewRow
	} from './import-shared.js';

	let {
		importKind,
		previewRows,
		parsedClassroomSheets,
		errorMessage,
		usedFallbackGrade = false,
		fallbackGrade = 1,
		importResult,
		isImporting,
		onReset,
		onImport
	}: {
		importKind: ImportKind;
		previewRows: PreviewRow[];
		parsedClassroomSheets: ParsedClassroomSheet[];
		errorMessage?: string;
		usedFallbackGrade?: boolean;
		fallbackGrade?: number;
		importResult: ImportResultSummary | null;
		isImporting: boolean;
		onReset: () => void;
		onImport: () => void;
	} = $props();

	let isShowingProblemsOnly = $state(false);
	let classroomPreviewTab = $state<'students' | 'room'>('students');
	let selectedGrade = $state<number | 'all' | 'unknown'>('all');

	// Reset local view filters whenever a new file or import kind is loaded.
	$effect(() => {
		const _resetKey = `${importKind}:${previewRows.length}:${parsedClassroomSheets.length}`;
		void _resetKey;
		isShowingProblemsOnly = false;
		classroomPreviewTab = 'students';
		selectedGrade = 'all';
	});

	const statusCounts = $derived.by(() => {
		const counts = { new: 0, update: 0, move: 0, error: 0 };
		for (const row of previewRows) {
			counts[row.status]++;
		}
		return counts;
	});
	const validRowCount = $derived(previewRows.length - statusCounts.error);

	const availableGrades = $derived(
		[...new Set(parsedClassroomSheets.map((sheetItem) => sheetItem.grade).filter((grade): grade is number => grade !== null))].sort(
			(first, second) => first - second
		)
	);
	const hasUnknownGrade = $derived(parsedClassroomSheets.some((sheetItem) => sheetItem.grade === null));

	function matchesSelectedGrade(sheetItem: ParsedClassroomSheet, targetGrade: number | 'all' | 'unknown') {
		if (targetGrade === 'all') {
			return true;
		}
		if (targetGrade === 'unknown') {
			return sheetItem.grade === null;
		}
		return sheetItem.grade === targetGrade;
	}

	function countForGrade(targetGrade: number | 'all' | 'unknown') {
		const matchingSheets = parsedClassroomSheets.filter((sheetItem) => matchesSelectedGrade(sheetItem, targetGrade));
		if (classroomPreviewTab === 'room') {
			return matchingSheets.length;
		}
		return matchingSheets.reduce((sum, sheetItem) => sum + sheetItem.rows.length, 0);
	}

	function hasErrorsInGrade(targetGrade: number | 'unknown') {
		return parsedClassroomSheets.some(
			(sheetItem) =>
				matchesSelectedGrade(sheetItem, targetGrade) &&
				(Boolean(sheetItem.error) || sheetItem.rows.some((row) => row.status === 'error'))
		);
	}

	const filteredClassroomSheets = $derived(
		parsedClassroomSheets.filter((sheetItem) => matchesSelectedGrade(sheetItem, selectedGrade))
	);
	const filteredPreviewRows = $derived<PreviewRow[]>(
		importKind === 'classrooms' ? filteredClassroomSheets.flatMap((sheetItem) => sheetItem.rows) : previewRows
	);
	const filteredProblemRowCount = $derived(
		filteredPreviewRows.filter((row) => row.status === 'error' || row.status === 'move').length
	);
</script>

<section class="card min-w-0 overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
		<h2 class="text-lead font-semibold">3. ตรวจสอบแล้วนำเข้า</h2>
		{#if previewRows.length}
			<div class="flex flex-wrap items-center gap-1.5 text-small">
				<Badge class={STATUS_CHIP_CLASS.new}><Plus size={13} class="shrink-0 text-present" />ใหม่ {statusCounts.new}</Badge>
				<Badge class={STATUS_CHIP_CLASS.update}><Check size={13} class="shrink-0 text-ink-faint" />อัปเดต {statusCounts.update}</Badge>
				{#if statusCounts.move}
					<Badge class={STATUS_CHIP_CLASS.move}><ArrowRightLeft size={13} class="shrink-0 text-late" />ย้ายห้อง {statusCounts.move}</Badge>
				{/if}
				{#if statusCounts.error}
					<Badge class={STATUS_CHIP_CLASS.error}><CircleAlert size={13} class="shrink-0 text-absent" />ผิดพลาด {statusCounts.error}</Badge>
				{/if}
			</div>
		{/if}
	</div>

	{#if errorMessage}
		<Alert class="m-5 flex items-start gap-2 py-2.5">
			<CircleAlert size={16} class="mt-0.5 shrink-0" />{errorMessage}
		</Alert>
	{:else if !previewRows.length}
		{#if importResult?.skippedItems.length}
			<ImportSkippedReport items={importResult.skippedItems} sourceFileName={importResult.sourceFileName} />
		{:else}
			<p class="px-5 py-16 text-center text-body text-ink-faint">เลือกไฟล์เพื่อดูตัวอย่างข้อมูลก่อนนำเข้า</p>
		{/if}
	{:else}
		{#if usedFallbackGrade}
			<p class="mx-5 mt-4 rounded-lg bg-mark-50 px-3 py-2 text-small text-mark-700">
				ไฟล์ไม่มีคอลัมน์ระดับชั้น — ใช้ ม.{fallbackGrade} กับทุกแถว
			</p>
		{/if}

		{#if importKind === 'classrooms'}
			<div class="space-y-2.5 border-b border-line px-5 py-3">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<ToggleGroup.Root
						type="single"
						class="tab-strip"
						aria-label="มุมมองตัวอย่างข้อมูลห้องเรียน"
						value={classroomPreviewTab}
						onValueChange={(nextTab) => (classroomPreviewTab = nextTab as 'students' | 'room')}
					>
						<ToggleGroup.Item value="students">
							รายชื่อนักเรียน<Badge variant="count" class={classroomPreviewTab === 'students' ? 'count-active' : ''}>{previewRows.length}</Badge>
						</ToggleGroup.Item>
						<ToggleGroup.Item value="room">
							ห้องและครูที่ปรึกษา<Badge variant="count" class={classroomPreviewTab === 'room' ? 'count-active' : ''}>{parsedClassroomSheets.length}</Badge>
						</ToggleGroup.Item>
					</ToggleGroup.Root>
				</div>

				{#if availableGrades.length > 1 || hasUnknownGrade}
					<ToggleGroup.Root
						type="single"
						class="flex flex-wrap items-center gap-1.5"
						aria-label="กรองตามระดับชั้น"
						value={String(selectedGrade)}
						onValueChange={(nextGrade) => (selectedGrade = nextGrade === 'all' || nextGrade === 'unknown' ? nextGrade : Number(nextGrade))}
					>
						<ToggleGroup.Item value="all" class="data-[state=off]:bg-page">
							ทั้งหมด<Badge variant="count" class={selectedGrade === 'all' ? 'count-active' : ''}>{countForGrade('all')}</Badge>
						</ToggleGroup.Item>
						{#each availableGrades as grade}
							{@const isSelected = selectedGrade === grade}
							{@const hasErrors = hasErrorsInGrade(grade)}
							<ToggleGroup.Item value={String(grade)} class="data-[state=off]:bg-page">
								{#if hasErrors}
									<span class="size-2 rounded-full bg-absent" title="มีแถวที่ผิดพลาด"></span>
								{/if}
								ม.{grade}<Badge variant="count" class={isSelected ? 'count-active' : ''}>{countForGrade(grade)}</Badge>
							</ToggleGroup.Item>
						{/each}
						{#if hasUnknownGrade}
							<ToggleGroup.Item value="unknown" class="data-[state=off]:bg-absent-50 data-[state=off]:text-absent-ink">
								ไม่ระบุชั้น<Badge variant="count" class={selectedGrade === 'unknown' ? 'count-active' : ''}>{countForGrade('unknown')}</Badge>
							</ToggleGroup.Item>
						{/if}
					</ToggleGroup.Root>
				{/if}
			</div>
		{/if}

		{#if importKind === 'classrooms' && classroomPreviewTab === 'room'}
			<ImportRoomPreview sheets={filteredClassroomSheets} />
		{:else}
			<ImportRowTable
				{importKind}
				rows={filteredPreviewRows}
				bind:isShowingProblemsOnly
				problemRowCount={filteredProblemRowCount}
			/>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
			<p class="text-small text-ink-faint">
				{#if statusCounts.error}
					แถวที่ผิดพลาดจะถูกข้าม — แก้ในไฟล์แล้วเลือกไฟล์ใหม่ได้
				{:else}
					ข้อมูลพร้อมนำเข้าทั้งหมด
				{/if}
			</p>
			<div class="flex gap-2">
				<Button variant="outline" onclick={onReset} disabled={isImporting}>ยกเลิก</Button>
				<Button onclick={onImport} disabled={isImporting || validRowCount === 0}>
					{#if isImporting}
						<LoaderCircle size={15} class="animate-spin" />
					{:else}
						<Upload size={15} />
					{/if}
					{statusCounts.error ? `นำเข้า ${validRowCount} แถว (ข้าม ${statusCounts.error})` : `นำเข้า ${validRowCount} แถว`}
				</Button>
			</div>
		</div>
	{/if}
</section>
