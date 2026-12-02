<script lang="ts">
	import { rosterStore } from '#lib/stores/roster.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import {
		normalizeRoomName,
		parseGrade,
		parsePeriods,
		parseRoomAndTeacher,
		parseStudentData,
		parseSubjects,
		type ExcelFile,
		type Sheet,
		type StudentImportRow
	} from '#lib/utils/room-excel-import.js';
	import { ArrowRightLeft, Check, CircleAlert, LoaderCircle, Plus, Upload } from '@lucide/svelte';
	import ImportRoomPreview from './ImportRoomPreview.svelte';
	import ImportRowTable from './ImportRowTable.svelte';
	import ImportSkippedReport from './ImportSkippedReport.svelte';
	import ImportStepsSidebar from './ImportStepsSidebar.svelte';
	import {
		buildSkippedItems,
		downloadImportTemplate,
		formatSkippedLogLine,
		normalizeTeacherKey,
		STATUS_CHIP_CLASS,
		type ImportKind,
		type ImportResultSummary,
		type ParsedClassroomSheet,
		type PreviewRow
	} from './import-shared.js';

	const requestedKind = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('type');
	let importKind = $state<ImportKind>(requestedKind === 'subjects' || requestedKind === 'periods' ? requestedKind : 'classrooms');
	let fileName = $state('');
	let sheets = $state<ExcelFile>([]);
	let readErrorMessage = $state('');
	let isShowingProblemsOnly = $state(false);
	let isImporting = $state(false);
	let importResult = $state<ImportResultSummary | null>(null);
	let fallbackGrade = $state(1);
	let classroomPreviewTab = $state<'students' | 'room'>('students');
	let selectedGrade = $state<number | 'all' | 'unknown'>('all');

	function resetFile() {
		fileName = '';
		sheets = [];
		readErrorMessage = '';
		isShowingProblemsOnly = false;
		classroomPreviewTab = 'students';
		selectedGrade = 'all';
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
	const classroomByName = $derived(new Map(rosterStore.classrooms.map((classroom) => [normalizeRoomName(classroom.name), classroom])));
	const existingTeacherKeys = $derived(new Set(rosterStore.teachers.map((teacher) => normalizeTeacherKey(teacher.name))));

	const parsedClassroomSheets = $derived.by<ParsedClassroomSheet[]>(() => {
		if (importKind !== 'classrooms') {
			return [];
		}
		const seenStudentByCode = new Map<string, string>();
		const seenRoomNames = new Set<string>();
		const seenTeacherKeys = new Set(existingTeacherKeys);

		return sheets.map((item) => {
			const roomInfo = parseRoomAndTeacher(item.data);
			const normalizedName = roomInfo.roomName ? normalizeRoomName(roomInfo.roomName) : '';
			const grade = normalizedName ? parseGrade(normalizedName) : null;
			const classroom = normalizedName ? classroomByName.get(normalizedName) : undefined;
			const studentResult = parseStudentData(item.data, rosterStore.students, classroom?.id);

			const sheetErrors: string[] = [];
			if (roomInfo.error) {
				sheetErrors.push(roomInfo.error);
			}
			if (!normalizedName) {
				sheetErrors.push('ไม่พบชื่อห้องในหัวชีต');
			} else if (grade === null) {
				sheetErrors.push(`ระบุระดับชั้นจาก "${normalizedName}" ไม่ได้ (ต้องเป็น ม.1–ม.6)`);
			} else if (seenRoomNames.has(normalizedName)) {
				sheetErrors.push(`ห้อง "${normalizedName}" ซ้ำกับชีตก่อนหน้า`);
			} else {
				seenRoomNames.add(normalizedName);
			}

			const teachers = roomInfo.teachers.map((teacherName) => {
				const key = normalizeTeacherKey(teacherName);
				const isNew = Boolean(key) && !seenTeacherKeys.has(key);
				if (key) {
					seenTeacherKeys.add(key);
				}
				return { name: teacherName, isNew };
			});

			const rows: StudentImportRow[] = studentResult.rows.map((row) => {
				const errors = [...row.errors, ...sheetErrors];
				if (row.code) {
					const previousRoom = seenStudentByCode.get(row.code);
					if (previousRoom) {
						errors.push(`รหัสซ้ำกับห้อง ${previousRoom}`);
					} else {
						seenStudentByCode.set(row.code, normalizedName || item.sheet);
					}
				}
				const isMovingToNewRoom = !classroom && row.status === 'update';
				const status: StudentImportRow['status'] = errors.length ? 'error' : isMovingToNewRoom ? 'move' : row.status;
				return {
					...row,
					roomName: normalizedName || item.sheet,
					classroomId: classroom?.id,
					errors,
					status
				};
			});

			return {
				sheetName: item.sheet,
				roomName: normalizedName,
				grade,
				classroomId: classroom?.id,
				teachers,
				rows,
				error: sheetErrors[0] ?? studentResult.error
			};
		});
	});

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
	const parseResult = $derived(parsedStudents ?? parsedSubjects ?? parsedPeriods);
	const previewRows = $derived((parseResult?.rows ?? []) as PreviewRow[]);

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
					const serverResult = await rosterStore.importClassrooms(classroomPayloads, skippedLines);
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

<div class="tab-strip mb-6" role="tablist" aria-label="ประเภทข้อมูล">
	{#each [['classrooms', 'ห้องเรียนและนักเรียน', rosterStore.classrooms.length], ['subjects', 'รายวิชา', academicStore.subjects.length], ['periods', 'คาบเรียน', academicStore.periods.length]] as [kindKey, label, existingCount]}
		{@const isSelected = importKind === kindKey}
		<button role="tab" aria-selected={isSelected} onclick={() => switchImportKind(kindKey as ImportKind)} class="tab {isSelected ? 'tab-active' : ''}">
			{label}<span class="count {isSelected ? 'count-active' : ''}">{existingCount}</span>
		</button>
	{/each}
</div>

<div class="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
	<ImportStepsSidebar
		{importKind}
		{fileName}
		bind:fallbackGrade
		{importResult}
		onSelectFile={handleFileSelected}
		onDownloadTemplate={() => downloadImportTemplate(importKind, academicStore.periods, schoolStore.info.name)}
	/>

	<!-- Preview -->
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

		{#if readErrorMessage || parseResult?.error}
			<p class="m-5 flex items-start gap-2 rounded-lg bg-absent-50 px-3 py-2.5 text-[15px] text-absent-ink" role="alert">
				<CircleAlert size={16} class="mt-0.5 shrink-0" />{readErrorMessage || parseResult?.error}
			</p>
		{:else if !previewRows.length}
			{#if importResult?.skippedItems.length}
				<ImportSkippedReport items={importResult.skippedItems} sourceFileName={importResult.sourceFileName} />
			{:else}
				<p class="px-5 py-16 text-center text-[15px] text-ink-faint">เลือกไฟล์เพื่อดูตัวอย่างข้อมูลก่อนนำเข้า</p>
			{/if}
		{:else}
			{#if parsedSubjects?.usedFallbackGrade}
				<p class="mx-5 mt-4 rounded-lg bg-mark-50 px-3 py-2 text-[14px] text-mark-700">
					ไฟล์ไม่มีคอลัมน์ระดับชั้น — ใช้ ม.{fallbackGrade} กับทุกแถว
				</p>
			{/if}

			{#if importKind === 'classrooms'}
				<div class="space-y-2.5 border-b border-line px-5 py-3">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div class="tab-strip" role="tablist" aria-label="มุมมองตัวอย่างข้อมูลห้องเรียน">
							<button
								role="tab"
								aria-selected={classroomPreviewTab === 'students'}
								onclick={() => (classroomPreviewTab = 'students')}
								class="tab {classroomPreviewTab === 'students' ? 'tab-active' : ''}"
							>
								รายชื่อนักเรียน<span class="count {classroomPreviewTab === 'students' ? 'count-active' : ''}">{previewRows.length}</span>
							</button>
							<button
								role="tab"
								aria-selected={classroomPreviewTab === 'room'}
								onclick={() => (classroomPreviewTab = 'room')}
								class="tab {classroomPreviewTab === 'room' ? 'tab-active' : ''}"
							>
								ห้องและครูที่ปรึกษา<span class="count {classroomPreviewTab === 'room' ? 'count-active' : ''}">{parsedClassroomSheets.length}</span>
							</button>
						</div>
					</div>

					{#if availableGrades.length > 1 || hasUnknownGrade}
						<div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="กรองตามระดับชั้น">
							<button
								role="tab"
								aria-selected={selectedGrade === 'all'}
								onclick={() => (selectedGrade = 'all')}
								class="tab {selectedGrade === 'all' ? 'tab-active' : 'bg-page text-ink-soft hover:text-ink'}"
							>
								ทั้งหมด<span class="count {selectedGrade === 'all' ? 'count-active' : ''}">{countForGrade('all')}</span>
							</button>
							{#each availableGrades as grade}
								{@const isSelected = selectedGrade === grade}
								{@const hasErrors = hasErrorsInGrade(grade)}
								<button
									role="tab"
									aria-selected={isSelected}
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
									role="tab"
									aria-selected={isSelected}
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
					<button class="btn-ghost" onclick={resetFile} disabled={isImporting}>ยกเลิก</button>
					<button class="btn-primary" onclick={runImport} disabled={isImporting || validRowCount === 0}>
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
</div>
