<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { refreshDirectory } from '#lib/stores/app-data.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { parsePeriods, parseSubjects, parseTeachers, type ExcelFile, type Sheet } from '#lib/utils/room-excel-import.js';
	import ImportPreviewPanel from './ImportPreviewPanel.svelte';
	import ImportStepsSidebar from './ImportStepsSidebar.svelte';
	import {
		buildSkippedItems,
		downloadImportTemplate,
		formatSkippedLogLine,
		parseClassroomWorkbook,
		type ImportKind,
		type ImportResultSummary,
		type ParsedClassroomSheet,
		type PreviewRow
	} from './import-shared.js';

	const requestedKind = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('type');
	let importKind = $state<ImportKind>(requestedKind === 'subjects' || requestedKind === 'periods' || requestedKind === 'teachers' ? requestedKind : 'classrooms');
	let fileName = $state('');
	let sheets = $state<ExcelFile>([]);
	let readErrorMessage = $state('');
	let isImporting = $state(false);
	let importResult = $state<ImportResultSummary | null>(null);
	let fallbackGrade = $state(1);

	function resetFile() {
		fileName = '';
		sheets = [];
		readErrorMessage = '';
	}

	function switchImportKind(nextKind: ImportKind) {
		importKind = nextKind;
		importResult = null;
		resetFile();
	}

	async function handleFileSelected(file: File | undefined) {
		resetFile();
		importResult = null;
		if (!file) {
			return;
		}
		fileName = file.name;
		if (!/\.xlsx$/i.test(file.name)) {
			readErrorMessage = 'รองรับเฉพาะไฟล์ .xlsx — ถ้าเป็น .xls หรือ .csv ให้เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx ก่อน';
			return;
		}
		try {
			const { default: readXlsxFile } = await import('read-excel-file/browser');
			sheets = (await readXlsxFile(file)) as ExcelFile;
		} catch {
			readErrorMessage = 'อ่านไฟล์ไม่ได้ — ตรวจว่าเป็นไฟล์ Excel (.xlsx) ที่ไม่ได้ตั้งรหัสผ่าน';
		}
	}

	const activeSheet = $derived<Sheet | null>(sheets[0]?.data ?? null);
	const parsedClassroomSheets = $derived<ParsedClassroomSheet[]>(
		importKind === 'classrooms'
			? parseClassroomWorkbook(sheets, classroomStore.classrooms, teacherStore.teachers, studentStore.students)
			: []
	);
	const parsedStudents = $derived.by(() => {
		if (importKind !== 'classrooms' || !sheets.length) {
			return null;
		}
		const rows = parsedClassroomSheets.flatMap((sheetItem) => sheetItem.rows);
		const firstError = parsedClassroomSheets.find((sheetItem) => sheetItem.error)?.error;
		return {
			rows,
			error: rows.length ? undefined : (firstError ?? 'ไม่มีข้อมูลนักเรียนในไฟล์')
		};
	});

	const parsedSubjects = $derived(activeSheet && importKind === 'subjects' ? parseSubjects(activeSheet, academicStore.subjects, fallbackGrade) : null);
	const parsedPeriods = $derived(activeSheet && importKind === 'periods' ? parsePeriods(activeSheet, academicStore.periods) : null);
	const parsedTeachers = $derived(
		activeSheet && importKind === 'teachers'
			? parseTeachers(
					activeSheet,
					teacherStore.teachers.map((teacher) => teacher.name),
					academicStore.subjects.map((subject) => subject.code)
				)
			: null
	);
	const parseResult = $derived(parsedStudents ?? parsedSubjects ?? parsedPeriods ?? parsedTeachers);
	const previewRows = $derived((parseResult?.rows ?? []) as PreviewRow[]);

	async function runImport() {
		if (isImporting || toastStore.isBusy) {
			return;
		}
		isImporting = true;
		try {
			await toastStore.withBusy(async () => {
				const skippedItems = buildSkippedItems(previewRows);
				const skippedLines = skippedItems.slice(0, 500).map(formatSkippedLogLine);
				const sourceFileName = fileName;

				if (parsedStudents) {
					const classroomPayloads = parsedClassroomSheets
						.filter((sheetItem) => sheetItem.roomName && sheetItem.grade !== null && !sheetItem.error)
						.map((sheetItem) => ({
							name: sheetItem.roomName,
							grade: sheetItem.grade!,
							teacherNames: sheetItem.teachers.map((teacher) => teacher.name),
							students: sheetItem.rows
								.filter((row) => row.status !== 'error')
								.map((row) => ({
									line: row.line,
									number: row.number,
									code: row.code,
									prefix: row.prefix,
									firstName: row.firstName,
									lastName: row.lastName
								}))
						}));
					const serverResult = await classroomStore.importExcel(classroomPayloads, skippedLines);
					await refreshDirectory(true);
					importResult = {
						created: serverResult.created,
						updated: serverResult.updated,
						skipped: skippedItems.length,
						classroomsCreated: serverResult.classroomsCreated,
						teachersCreated: serverResult.teachersCreated,
						sourceFileName,
						skippedItems
					};
					const summaryParts = [
						...(serverResult.classroomsCreated ? [`ห้องใหม่ ${serverResult.classroomsCreated}`] : []),
						...(serverResult.teachersCreated ? [`ครูใหม่ ${serverResult.teachersCreated}`] : []),
						`เพิ่ม ${serverResult.created}`,
						`อัปเดต ${serverResult.updated}`
					];
					toastStore.show(`นำเข้าแล้ว: ${summaryParts.join(' · ')}`);
				} else if (parsedTeachers) {
					const validRows = parsedTeachers.rows.filter((row) => row.status !== 'error');
					const serverResult = await teacherStore.importExcel(
						validRows.map((row) => ({ line: row.line, name: row.name, subjectCodes: row.subjectCodes })),
						skippedLines
					);
					await refreshDirectory(true);
					importResult = { ...serverResult, skipped: skippedItems.length, sourceFileName, skippedItems };
					toastStore.show(`นำเข้าแล้ว: ครูใหม่ ${serverResult.created} · อัปเดต ${serverResult.updated}`);
				} else if (parsedPeriods) {
					const validRows = parsedPeriods.rows.filter((row) => row.status !== 'error');
					const serverResult = await academicStore.importPeriods(
						validRows.map((row) => ({
							line: row.line,
							number: row.number,
							start: row.start,
							end: row.end
						})),
						skippedLines
					);
					importResult = { ...serverResult, skipped: skippedItems.length, sourceFileName, skippedItems };
					toastStore.show(`นำเข้าแล้ว: เพิ่ม ${serverResult.created} · อัปเดต ${serverResult.updated}`);
				} else {
					const validRows = parsedSubjects!.rows.filter((row) => row.status !== 'error');
					const serverResult = await academicStore.importSubjects(
						validRows.map((row) => ({
							line: row.line,
							grade: row.grade!,
							code: row.code,
							name: row.name
						})),
						skippedLines
					);
					importResult = { ...serverResult, skipped: skippedItems.length, sourceFileName, skippedItems };
					toastStore.show(`นำเข้าแล้ว: เพิ่ม ${serverResult.created} · อัปเดต ${serverResult.updated}`);
				}
				resetFile();
			}, 'กำลังนำเข้าข้อมูลจาก Excel...');
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isImporting = false;
		}
	}
</script>

<PageHeader title="นำเข้าจาก Excel" subtitle="เพิ่มหรืออัปเดตข้อมูลทีละมากๆ จากไฟล์ .xlsx — ดูตัวอย่างก่อนนำเข้าทุกครั้ง ระบบไม่ลบข้อมูลเดิม" />

<ToggleGroup.Root type="single" class="tab-strip mb-6" aria-label="ประเภทข้อมูล" value={importKind} onValueChange={(nextKind) => switchImportKind(nextKind as ImportKind)}>
	{#each [['classrooms', 'ห้องเรียนและนักเรียน', classroomStore.classrooms.length], ['teachers', 'ครู', teacherStore.teachers.length], ['subjects', 'รายวิชา', academicStore.subjects.length], ['periods', 'คาบเรียน', academicStore.periods.length]] as [kindKey, label, existingCount]}
		{@const isSelected = importKind === kindKey}
		<ToggleGroup.Item value={String(kindKey)}>
			{label}<Badge variant="count" class={isSelected ? 'count-active' : ''}>{existingCount}</Badge>
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>

<div class="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
	<ImportStepsSidebar
		{importKind}
		{fileName}
		bind:fallbackGrade
		{importResult}
		onSelectFile={handleFileSelected}
		onDownloadTemplate={() => downloadImportTemplate(importKind, academicStore.periods, schoolStore.info.name)}
	/>

	<ImportPreviewPanel
		{importKind}
		{previewRows}
		{parsedClassroomSheets}
		errorMessage={readErrorMessage || parseResult?.error}
		usedFallbackGrade={Boolean(parsedSubjects?.usedFallbackGrade)}
		{fallbackGrade}
		{importResult}
		{isImporting}
		onReset={resetFile}
		onImport={runImport}
	/>
</div>
