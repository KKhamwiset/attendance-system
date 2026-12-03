<script lang="ts">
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
		<h2 class="text-[17px] font-semibold">3. ตรวจสอบแล้วนำเข้า</h2>
		{#if previewRows.length}
			<div class="flex flex-wrap items-center gap-1.5 text-[14px]">
				<span class="chip {STATUS_CHIP_CLASS.new}"><Plus size={13} class="shrink-0 text-present" />ใหม่ {statusCounts.new}</span>
				<span class="chip {STATUS_CHIP_CLASS.update}"><Check size={13} class="shrink-0 text-ink-faint" />อัปเดต {statusCounts.update}</span>
				{#if statusCounts.move}
					<span class="chip {STATUS_CHIP_CLASS.move}"><ArrowRightLeft size={13} class="shrink-0 text-late" />ย้ายห้อง {statusCounts.move}</span>
				{/if}
				{#if statusCounts.error}
					<span class="chip {STATUS_CHIP_CLASS.error}"><CircleAlert size={13} class="shrink-0 text-absent" />ผิดพลาด {statusCounts.error}</span>
				{/if}
			</div>
		{/if}
	</div>

	{#if errorMessage}
		<p class="m-5 flex items-start gap-2 rounded-lg bg-absent-50 px-3 py-2.5 text-[15px] text-absent-ink" role="alert">
			<CircleAlert size={16} class="mt-0.5 shrink-0" />{errorMessage}
		</p>
	{:else if !previewRows.length}
		{#if importResult?.skippedItems.length}
			<ImportSkippedReport items={importResult.skippedItems} sourceFileName={importResult.sourceFileName} />
		{:else}
			<p class="px-5 py-16 text-center text-[15px] text-ink-faint">เลือกไฟล์เพื่อดูตัวอย่างข้อมูลก่อนนำเข้า</p>
		{/if}
	{:else}
		{#if usedFallbackGrade}
			<p class="mx-5 mt-4 rounded-lg bg-mark-50 px-3 py-2 text-[14px] text-mark-700">
				ไฟล์ไม่มีคอลัมน์ระดับชั้น — ใช้ ม.{fallbackGrade} กับทุกแถว
			</p>
		{/if}

		{#if importKind === 'classrooms'}
			<div class="space-y-2.5 border-b border-line px-5 py-3">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div class="tab-strip" role="group" aria-label="มุมมองตัวอย่างข้อมูลห้องเรียน">
						<button
							aria-pressed={classroomPreviewTab === 'students'}
							onclick={() => (classroomPreviewTab = 'students')}
							class="tab {classroomPreviewTab === 'students' ? 'tab-active' : ''}"
						>
							รายชื่อนักเรียน<span class="count {classroomPreviewTab === 'students' ? 'count-active' : ''}">{previewRows.length}</span>
						</button>
						<button
							aria-pressed={classroomPreviewTab === 'room'}
							onclick={() => (classroomPreviewTab = 'room')}
							class="tab {classroomPreviewTab === 'room' ? 'tab-active' : ''}"
						>
							ห้องและครูที่ปรึกษา<span class="count {classroomPreviewTab === 'room' ? 'count-active' : ''}">{parsedClassroomSheets.length}</span>
						</button>
					</div>
				</div>

				{#if availableGrades.length > 1 || hasUnknownGrade}
					<div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="กรองตามระดับชั้น">
						<button
							aria-pressed={selectedGrade === 'all'}
							onclick={() => (selectedGrade = 'all')}
							class="tab {selectedGrade === 'all' ? 'tab-active' : 'bg-page text-ink-soft hover:text-ink'}"
						>
							ทั้งหมด<span class="count {selectedGrade === 'all' ? 'count-active' : ''}">{countForGrade('all')}</span>
						</button>
						{#each availableGrades as grade}
							{@const isSelected = selectedGrade === grade}
							{@const hasErrors = hasErrorsInGrade(grade)}
							<button
								aria-pressed={isSelected}
								onclick={() => (selectedGrade = grade)}
								class="tab {isSelected ? 'tab-active' : 'bg-page text-ink-soft hover:text-ink'}"
							>
								{#if hasErrors}
									<span class="size-2 rounded-full bg-absent" title="มีแถวที่ผิดพลาด"></span>
								{/if}
								ม.{grade}<span class="count {isSelected ? 'count-active' : ''}">{countForGrade(grade)}</span>
							</button>
						{/each}
						{#if hasUnknownGrade}
							{@const isSelected = selectedGrade === 'unknown'}
							<button
								aria-pressed={isSelected}
								onclick={() => (selectedGrade = 'unknown')}
								class="tab {isSelected ? 'tab-active' : 'bg-absent-50 text-absent-ink'}"
							>
								ไม่ระบุชั้น<span class="count {isSelected ? 'count-active' : ''}">{countForGrade('unknown')}</span>
							</button>
						{/if}
					</div>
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
			<p class="text-[14px] text-ink-faint">
				{#if statusCounts.error}
					แถวที่ผิดพลาดจะถูกข้าม — แก้ในไฟล์แล้วเลือกไฟล์ใหม่ได้
				{:else}
					ข้อมูลพร้อมนำเข้าทั้งหมด
				{/if}
			</p>
			<div class="flex gap-2">
				<button class="btn-ghost" onclick={onReset} disabled={isImporting}>ยกเลิก</button>
				<button class="btn-primary" onclick={onImport} disabled={isImporting || validRowCount === 0}>
					{#if isImporting}
						<LoaderCircle size={15} class="animate-spin" />
					{:else}
						<Upload size={15} />
					{/if}
					{statusCounts.error ? `นำเข้า ${validRowCount} แถว (ข้าม ${statusCounts.error})` : `นำเข้า ${validRowCount} แถว`}
				</button>
			</div>
		</div>
	{/if}
</section>
