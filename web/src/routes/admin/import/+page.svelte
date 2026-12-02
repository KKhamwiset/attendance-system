<script lang="ts">
	import { rosterStore } from "#lib/stores/roster.svelte.js";
	import { academicStore } from "#lib/stores/academic.svelte.js";
	import { toastStore } from "#lib/stores/toast.svelte.js";
	import PageHeader from "#lib/components/PageHeader.svelte";
	import {
		parseStudents,
		parseSubjects,
		parsePeriods,
		type Sheet,
		type StudentImportRow,
		type SubjectImportRow,
		type PeriodImportRow,
	} from "#lib/utils/room-excel-import.js";

	import {
		Download,
		FileSpreadsheet,
		Upload,
		LoaderCircle,
		CircleAlert,
	} from "@lucide/svelte";

	type ImportKind = "students" | "subjects" | "periods" | "teacher";
	const requestedKind =
		typeof location === "undefined"
			? null
			: new URLSearchParams(location.search).get("type");
	let importKind = $state<ImportKind>(
		requestedKind === "subjects" ||
			requestedKind === "periods" ||
			requestedKind === "teacher"
			? requestedKind
			: "students",
	);
	let fileName = $state("");
	let sheet = $state<Sheet | null>(null);
	let readErrorMessage = $state("");
	let isShowingProblemsOnly = $state(false);
	let isImporting = $state(false);
	let importResult = $state<{
		created: number;
		updated: number;
		skipped: number;
	} | null>(null);
	let fileInput = $state<HTMLInputElement>();
	let fallbackGrade = $state(1);

	function resetFile() {
		fileName = "";
		sheet = null;
		readErrorMessage = "";
		isShowingProblemsOnly = false;
		if (fileInput) {
			fileInput.value = "";
		}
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
			readErrorMessage =
				'รองรับเฉพาะไฟล์ .xlsx — ถ้าเป็น .xls หรือ .csv ให้เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx ก่อน';
			return;
		}
		try {
			const { readSheet } = await import("read-excel-file/browser");
			sheet = (await readSheet(file)) as Sheet;
		} catch {
			readErrorMessage =
				"อ่านไฟล์ไม่ได้ — ตรวจว่าเป็นไฟล์ Excel (.xlsx) ที่ไม่ได้ตั้งรหัสผ่าน";
		}
	}

	// Re-parsed whenever the sheet, the data it's matched against, or the fallback grade changes.
	const parsedStudents = $derived(
		sheet && importKind === "students"
			? parseStudents(sheet, rosterStore.classrooms, rosterStore.students)
			: null,
	);
	const parsedSubjects = $derived(
		sheet && importKind === "subjects"
			? parseSubjects(sheet, academicStore.subjects, fallbackGrade)
			: null,
	);
	const parsedPeriods = $derived(
		sheet && importKind === "periods"
			? parsePeriods(sheet, academicStore.periods)
			: null,
	);
	const parseResult = $derived(
		parsedStudents ?? parsedSubjects ?? parsedPeriods,
	);
	const previewRows = $derived(
		(parseResult?.rows ?? []) as (
			| StudentImportRow
			| SubjectImportRow
			| PeriodImportRow
		)[],
	);
	const statusCounts = $derived.by(() => {
		const counts = { new: 0, update: 0, move: 0, error: 0 };
		for (const row of previewRows) counts[row.status]++;
		return counts;
	});
	const validRowCount = $derived(previewRows.length - statusCounts.error);
	const visibleRows = $derived(
		(isShowingProblemsOnly
			? previewRows.filter(
					(row) => row.status === "error" || row.status === "move",
				)
			: previewRows
		).slice(0, 500),
	);

	async function runImport() {
		isImporting = true;
		try {
			let serverResult: { created: number; updated: number };
			if (parsedStudents) {
				const validRows = parsedStudents.rows.filter(
					(row) => row.status !== "error",
				);
				serverResult = await rosterStore.importStudents(
					validRows.map((row) => ({
						line: row.line,
						classroomId: row.classroomId!,
						number: row.number,
						code: row.code,
						prefix: row.prefix,
						firstName: row.firstName,
						lastName: row.lastName,
					})),
				);
			} else if (parsedPeriods) {
				const validRows = parsedPeriods.rows.filter(
					(row) => row.status !== "error",
				);
				serverResult = await academicStore.importPeriods(
					validRows.map((row) => ({
						line: row.line,
						number: row.number,
						start: row.start,
						end: row.end,
					})),
				);
			} else {
				const validRows = parsedSubjects!.rows.filter(
					(row) => row.status !== "error",
				);
				serverResult = await academicStore.importSubjects(
					validRows.map((row) => ({
						line: row.line,
						grade: row.grade!,
						code: row.code,
						name: row.name,
					})),
				);
			}
			importResult = { ...serverResult, skipped: statusCounts.error };
			toastStore.show(
				`นำเข้าแล้ว: เพิ่ม ${serverResult.created} · อัปเดต ${serverResult.updated}`,
			);
			resetFile();
		} catch (error) {
			toastStore.show((error as Error).message, "error");
		} finally {
			isImporting = false;
		}
	}

	async function downloadTemplate() {
		const { default: writeXlsxFile } = await import(
			"write-excel-file/browser"
		);
		const toHeaderCell = (title: string) => ({
			value: title,
			fontWeight: "bold" as const,
		});
		const toCell = (value: string | number) => ({ value });
		if (importKind === "students") {
			const exampleRoomNames = rosterStore.classrooms
				.slice(0, 2)
				.map((classroom) => classroom.name);
			const firstRoomName = exampleRoomNames[0] ?? "ม.1/1";
			const secondRoomName = exampleRoomNames[1] ?? firstRoomName;
			await writeXlsxFile([
				[
					"ห้อง",
					"เลขที่",
					"รหัสนักเรียน",
					"คำนำหน้า",
					"ชื่อ",
					"นามสกุล",
				].map(toHeaderCell),
				[firstRoomName, 1, "67001", "นาย", "สมชาย", "ใจดี"].map(toCell),
				[firstRoomName, 2, "67002", "นางสาว", "สมหญิง", "รักเรียน"].map(
					toCell,
				),
				[secondRoomName, 1, "67003", "นาย", "ธนกร", "มีสุข"].map(
					toCell,
				),
			]).toFile("แม่แบบ-นักเรียน.xlsx");
		} else if (importKind === "periods") {
			const examplePeriods = academicStore.periods.length
				? academicStore.periods
				: [
						{ number: 1, start: "08:30", end: "09:20" },
						{ number: 2, start: "09:20", end: "10:10" },
					];
			await writeXlsxFile([
				["คาบ", "เวลาเริ่ม", "เวลาสิ้นสุด"].map(toHeaderCell),
				...examplePeriods.map((period) =>
					[period.number, period.start, period.end].map(toCell),
				),
			]).toFile("แม่แบบ-คาบเรียน.xlsx");
		} else {
			await writeXlsxFile([
				["ระดับชั้น", "รหัสวิชา", "ชื่อวิชา"].map(toHeaderCell),
				["ม.1", "ท21101", "ภาษาไทย 1"].map(toCell),
				["ม.1", "ค21101", "คณิตศาสตร์ 1"].map(toCell),
				["ม.2", "ท22101", "ภาษาไทย 3"].map(toCell),
			]).toFile("แม่แบบ-รายวิชา.xlsx");
		}
	}

	const STATUS_LABEL = {
		new: "ใหม่",
		update: "อัปเดต",
		move: "ย้ายห้อง",
		error: "ผิดพลาด",
	} as const;
	const STATUS_CHIP_CLASS = {
		new: "bg-present-50 text-present-ink ring-present/40",
		update: "bg-page text-ink-soft ring-line-strong",
		move: "bg-mark-50 text-mark-700 ring-mark-400/40",
		error: "bg-red-50 text-red-700 ring-red-200",
	} as const;
</script>

<PageHeader
	title="นำเข้าจาก Excel"
	subtitle="เพิ่มหรืออัปเดตข้อมูลทีละมากๆ จากไฟล์ .xlsx — ดูตัวอย่างก่อนนำเข้าทุกครั้ง ระบบไม่ลบข้อมูลเดิม"
/>

<div class="tab-strip mb-6" role="tablist" aria-label="ประเภทข้อมูล">
	{#each [["students", "รายชื่อนักเรียน", rosterStore.students.length], ["subjects", "รายวิชา", academicStore.subjects.length], ["periods", "คาบเรียน", academicStore.periods.length]] as [kindKey, label, existingCount]}
		{@const isSelected = importKind === kindKey}
		<button
			role="tab"
			aria-selected={isSelected}
			onclick={() => switchImportKind(kindKey as ImportKind)}
			class="tab {isSelected ? 'tab-active' : ''}"
		>
			{label}<span class="count {isSelected ? 'count-active' : ''}">
				{existingCount}
			</span>
		</button>
	{/each}
</div>

<div class="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
	<!-- Steps (side by side until xl, then a column next to the preview) -->
	<div class="grid content-start gap-5 md:grid-cols-2 xl:grid-cols-1">
		<section class="card p-5">
			<h2 class="text-[17px] font-semibold">1. เตรียมไฟล์</h2>
			{#if importKind === "students"}
				<p class="mt-2 text-[15px] leading-relaxed text-ink-soft">
					คอลัมน์: <b>ห้อง</b>, เลขที่, <b>รหัสนักเรียน</b>, คำนำหน้า,
					<b>ชื่อ</b>, <b>นามสกุล</b> — หรือใช้คอลัมน์เดียว "ชื่อ-สกุล"
					(เช่น นายสมชาย ใจดี) ก็ได้
				</p>
				<ul
					class="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-faint"
				>
					<li>
						ห้องต้องมีอยู่ในระบบแล้ว เขียน "ม.4/1" หรือ "4/1" ก็ได้
					</li>
					<li>
						รหัสนักเรียนที่มีอยู่แล้ว = อัปเดตข้อมูล (ย้ายห้องได้)
					</li>
					<li>ไม่มีเลขที่ = เรียงให้ตามลำดับในไฟล์</li>
				</ul>
			{:else if importKind === "periods"}
				<p class="mt-2 text-[15px] leading-relaxed text-ink-soft">
					คอลัมน์: <b>คาบ</b>, <b>เวลาเริ่ม</b>, <b>เวลาสิ้นสุด</b> (เช่น
					08:30)
				</p>
				<ul
					class="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-faint"
				>
					<li>คาบที่มีอยู่แล้ว = แก้เวลา · คาบใหม่ = เพิ่ม</li>
					<li>
						คาบที่ไม่อยู่ในไฟล์ยังอยู่เหมือนเดิม
						(ลบได้ที่หน้าคาบเรียน)
					</li>
					<li>เวลาแต่ละคาบห้ามทับกัน</li>
				</ul>
			{:else}
				<p class="mt-2 text-[15px] leading-relaxed text-ink-soft">
					คอลัมน์: ระดับชั้น (ม.1–ม.6), <b>รหัสวิชา</b>,
					<b>ชื่อวิชา</b>
				</p>
				<ul
					class="mt-2 list-disc space-y-1 pl-5 text-[14px] text-ink-faint"
				>
					<li>รหัสวิชาที่มีแล้วในชั้นเดียวกัน = อัปเดตชื่อวิชา</li>
					<li>ไม่มีคอลัมน์ระดับชั้น = ใช้ชั้นที่เลือกด้านล่าง</li>
				</ul>
			{/if}
			<button class="btn-ghost mt-4 w-full" onclick={downloadTemplate}>
				<Download size={15} />ดาวน์โหลดไฟล์ตัวอย่าง
			</button>
		</section>

		<section class="card p-5">
			<h2 class="text-[17px] font-semibold">2. เลือกไฟล์</h2>
			<label
				class="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-brand-200 hover:bg-brand-50/40"
				ondragover={(event) => event.preventDefault()}
				ondrop={(event) => {
					event.preventDefault();
					handleFileSelected(event.dataTransfer?.files[0]);
				}}
			>
				<FileSpreadsheet size={26} class="text-brand-500" />
				<span class="text-[15px] text-ink-soft">
					{fileName || "คลิกเพื่อเลือก หรือวางไฟล์ .xlsx ที่นี่"}
				</span>
				<input
					bind:this={fileInput}
					type="file"
					accept=".xlsx"
					class="sr-only"
					onchange={(event) =>
						handleFileSelected(event.currentTarget.files?.[0])}
				/>
			</label>
			{#if importKind === "subjects"}
				<label class="label mt-4" for="fallback-grade">
					ระดับชั้น (ใช้เมื่อไฟล์ไม่มีคอลัมน์ระดับชั้น)
				</label>
				<select
					id="fallback-grade"
					class="input"
					bind:value={fallbackGrade}
				>
					{#each [1, 2, 3, 4, 5, 6] as grade}<option value={grade}>
							ม.{grade}
						</option>{/each}
				</select>
			{/if}
		</section>

		{#if importResult}
			<section
				class="card border-present/40 bg-present-50/60 p-5 text-[15px] text-present-ink"
				role="status"
			>
				<p class="font-semibold">นำเข้าเรียบร้อย</p>
				<p class="mt-1">
					{`เพิ่มใหม่ ${importResult.created} · อัปเดต ${importResult.updated}`}{importResult.skipped
						? ` · ข้าม ${importResult.skipped} แถวที่ผิดพลาด`
						: ""}
				</p>
			</section>
		{/if}
	</div>

	<!-- Preview -->
	<section class="card min-w-0 overflow-hidden">
		<div
			class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4"
		>
			<h2 class="text-[17px] font-semibold">3. ตรวจสอบแล้วนำเข้า</h2>
			{#if previewRows.length}
				<div class="flex flex-wrap items-center gap-1.5 text-[14px]">
					<span
						class="chip whitespace-nowrap {STATUS_CHIP_CLASS.new}"
					>
						ใหม่ {statusCounts.new}
					</span>
					<span
						class="chip whitespace-nowrap {STATUS_CHIP_CLASS.update}"
					>
						อัปเดต {statusCounts.update}
					</span>
					{#if statusCounts.move}<span
							class="chip whitespace-nowrap {STATUS_CHIP_CLASS.move}"
						>
							ย้ายห้อง {statusCounts.move}
						</span>{/if}
					{#if statusCounts.error}<span
							class="chip whitespace-nowrap {STATUS_CHIP_CLASS.error}"
						>
							ผิดพลาด {statusCounts.error}
						</span>{/if}
				</div>
			{/if}
		</div>

		{#if readErrorMessage || parseResult?.error}
			<p
				class="m-5 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2.5 text-[15px] text-red-700"
				role="alert"
			>
				<CircleAlert
					size={16}
					class="mt-0.5 shrink-0"
				/>{readErrorMessage || parseResult?.error}
			</p>
		{:else if !previewRows.length}
			<p class="px-5 py-16 text-center text-[15px] text-ink-faint">
				เลือกไฟล์เพื่อดูตัวอย่างข้อมูลก่อนนำเข้า
			</p>
		{:else}
			{#if parsedSubjects?.usedFallbackGrade}
				<p
					class="mx-5 mt-4 rounded-lg bg-mark-50 px-3 py-2 text-[14px] text-mark-700"
				>
					ไฟล์ไม่มีคอลัมน์ระดับชั้น — ใช้ ม.{fallbackGrade} กับทุกแถว
				</p>
			{/if}
			<div class="flex items-center justify-between gap-3 px-5 py-3">
				<label
					class="flex items-center gap-2 text-[14px] text-ink-soft"
				>
					<input
						type="checkbox"
						bind:checked={isShowingProblemsOnly}
						class="size-4 accent-brand-600"
					/>แสดงเฉพาะแถวที่ต้องตรวจ (ผิดพลาด / ย้ายห้อง)
				</label>
				<span class="text-[14px] text-ink-faint">
					{previewRows.length} แถว{#if visibleRows.length < (isShowingProblemsOnly ? statusCounts.error + statusCounts.move : previewRows.length)}
						· แสดง {visibleRows.length} แถวแรก{/if}
				</span>
			</div>
			<div class="max-h-[520px] overflow-auto border-t border-line">
				<table class="w-full">
					<thead class="sticky top-0 bg-white">
						<tr>
							<th class="th w-14">แถว</th>
							<th class="th w-24">สถานะ</th>
							{#if importKind === "students"}
								<th class="th">ห้อง</th><th
									class="th whitespace-nowrap"
								>
									เลขที่
								</th><th class="th">รหัส</th><th class="th">
									ชื่อ - สกุล
								</th>
							{:else if importKind === "periods"}
								<th class="th">คาบ</th><th class="th">
									เวลาเริ่ม
								</th><th class="th">เวลาสิ้นสุด</th>
							{:else}
								<th class="th">ชั้น</th><th class="th">
									รหัสวิชา
								</th><th class="th">ชื่อวิชา</th>
							{/if}
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each visibleRows as row (row.line)}
							<tr
								class={row.status === "error"
									? "bg-red-50/50"
									: ""}
							>
								<td class="td mono text-ink-faint">
									{row.line}
								</td>
								<td class="td">
									<span
										class="chip whitespace-nowrap {STATUS_CHIP_CLASS[
											row.status
										]}"
									>
										{STATUS_LABEL[row.status]}
									</span>
								</td>
								{#if "roomName" in row}
									<td class="td whitespace-nowrap">
										{row.roomName || "—"}
									</td>
									<td class="td mono">{row.number}</td>
									<td class="td mono">{row.code || "—"}</td>
									<td class="td min-w-48">
										{row.prefix}{row.firstName}
										{row.lastName}
									</td>
								{:else if "start" in row}
									<td class="td mono">
										{Number.isNaN(row.number)
											? "—"
											: row.number}
									</td>
									<td class="td mono">{row.start || "—"}</td>
									<td class="td mono">{row.end || "—"}</td>
								{:else}
									<td class="td">
										{row.grade ? `ม.${row.grade}` : "—"}
									</td>
									<td class="td mono">{row.code || "—"}</td>
									<td class="td">{row.name || "—"}</td>
								{/if}
							</tr>
							{#if row.errors.length}
								<tr class="bg-red-50/50">
									<td></td><td
										colspan="5"
										class="px-4 pb-2.5 text-[14px] text-red-700"
									>
										{row.errors.join(" · ")}
									</td>
								</tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
			<div
				class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3"
			>
				<p class="text-[14px] text-ink-faint">
					{#if statusCounts.error}แถวที่ผิดพลาดจะถูกข้าม —
						แก้ในไฟล์แล้วเลือกไฟล์ใหม่ได้{:else}ข้อมูลพร้อมนำเข้าทั้งหมด{/if}
				</p>
				<div class="flex gap-2">
					<button
						class="btn-ghost"
						onclick={resetFile}
						disabled={isImporting}
					>
						ยกเลิก
					</button>
					<button
						class="btn-primary"
						onclick={runImport}
						disabled={isImporting || validRowCount === 0}
					>
						{#if isImporting}<LoaderCircle
								size={15}
								class="animate-spin"
							/>{:else}<Upload
								size={15}
							/>{/if}{statusCounts.error
							? `นำเข้า ${validRowCount} แถว (ข้าม ${statusCounts.error})`
							: `นำเข้า ${validRowCount} แถว`}
					</button>
				</div>
			</div>
		{/if}
	</section>
</div>
