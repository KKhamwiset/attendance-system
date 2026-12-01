<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { parseStudents, parseSubjects, type Sheet, type StudentImportRow, type SubjectImportRow } from '#lib/excel-import.js';
	import { Download, FileSpreadsheet, Upload, LoaderCircle, CircleAlert } from '@lucide/svelte';

	type Kind = 'students' | 'subjects';
	let kind = $state<Kind>('students');
	let fileName = $state('');
	let sheet = $state<Sheet | null>(null);
	let readError = $state('');
	let onlyProblems = $state(false);
	let busy = $state(false);
	let result = $state<{ created: number; updated: number; skipped: number } | null>(null);
	let fileInput = $state<HTMLInputElement>();
	let fallbackGrade = $state(1);

	function reset() {
		fileName = '';
		sheet = null;
		readError = '';
		onlyProblems = false;
		if (fileInput) fileInput.value = '';
	}
	function switchKind(k: Kind) {
		kind = k;
		result = null;
		reset();
	}

	async function onFile(file: File | undefined) {
		reset();
		result = null;
		if (!file) return;
		fileName = file.name;
		if (!/\.xlsx$/i.test(file.name)) {
			readError = 'รองรับเฉพาะไฟล์ .xlsx — ถ้าเป็น .xls หรือ .csv ให้เปิดใน Excel แล้ว "บันทึกเป็น" .xlsx ก่อน';
			return;
		}
		try {
			const { readSheet } = await import('read-excel-file/browser');
			sheet = (await readSheet(file)) as Sheet;
		} catch {
			readError = 'อ่านไฟล์ไม่ได้ — ตรวจว่าเป็นไฟล์ Excel (.xlsx) ที่ไม่ได้ตั้งรหัสผ่าน';
		}
	}

	// Re-parsed whenever the sheet, the data it's matched against, or the fallback grade changes.
	const students = $derived(sheet && kind === 'students' ? parseStudents(sheet, app.classrooms, app.students) : null);
	const subjects = $derived(sheet && kind === 'subjects' ? parseSubjects(sheet, app.subjects, fallbackGrade) : null);
	const parsed = $derived(students ?? subjects);
	const rows = $derived((parsed?.rows ?? []) as (StudentImportRow | SubjectImportRow)[]);
	const counts = $derived.by(() => {
		const c = { new: 0, update: 0, move: 0, error: 0 };
		for (const r of rows) c[r.status]++;
		return c;
	});
	const valid = $derived(rows.length - counts.error);
	const shown = $derived((onlyProblems ? rows.filter((r) => r.status === 'error' || r.status === 'move') : rows).slice(0, 500));

	async function runImport() {
		busy = true;
		try {
			let res: { created: number; updated: number };
			if (students) {
				const ok = students.rows.filter((r) => r.status !== 'error');
				res = await app.importStudents(
					ok.map((r) => ({ line: r.line, classroomId: r.classroomId!, number: r.number, code: r.code, prefix: r.prefix, firstName: r.firstName, lastName: r.lastName }))
				);
			} else {
				const ok = subjects!.rows.filter((r) => r.status !== 'error');
				res = await app.importSubjects(ok.map((r) => ({ line: r.line, grade: r.grade!, code: r.code, name: r.name })));
			}
			result = { ...res, skipped: counts.error };
			app.toast(`นำเข้าแล้ว: เพิ่ม ${res.created} · อัปเดต ${res.updated}`);
			reset();
		} catch (e) {
			app.toast((e as Error).message, 'err');
		} finally {
			busy = false;
		}
	}

	async function downloadTemplate() {
		const { default: writeXlsxFile } = await import('write-excel-file/browser');
		const head = (v: string) => ({ value: v, fontWeight: 'bold' as const });
		if (kind === 'students') {
			const rooms = app.classrooms.slice(0, 2).map((c) => c.name);
			const r1 = rooms[0] ?? 'ม.1/1';
			const r2 = rooms[1] ?? r1;
			await writeXlsxFile([
				['ห้อง', 'เลขที่', 'รหัสนักเรียน', 'คำนำหน้า', 'ชื่อ', 'นามสกุล'].map(head),
				[r1, 1, '67001', 'นาย', 'สมชาย', 'ใจดี'].map((value) => ({ value })),
				[r1, 2, '67002', 'นางสาว', 'สมหญิง', 'รักเรียน'].map((value) => ({ value })),
				[r2, 1, '67003', 'นาย', 'ธนกร', 'มีสุข'].map((value) => ({ value }))
			]).toFile('แม่แบบ-นักเรียน.xlsx');
		} else {
			await writeXlsxFile([
				['ระดับชั้น', 'รหัสวิชา', 'ชื่อวิชา'].map(head),
				['ม.1', 'ท21101', 'ภาษาไทย 1'].map((value) => ({ value })),
				['ม.1', 'ค21101', 'คณิตศาสตร์ 1'].map((value) => ({ value })),
				['ม.2', 'ท22101', 'ภาษาไทย 3'].map((value) => ({ value }))
			]).toFile('แม่แบบ-รายวิชา.xlsx');
		}
	}

	const STATUS_LABEL = { new: 'ใหม่', update: 'อัปเดต', move: 'ย้ายห้อง', error: 'ผิดพลาด' } as const;
	const STATUS_TONE = {
		new: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
		update: 'bg-slate-50 text-slate-600 ring-line-strong',
		move: 'bg-mark-50 text-mark-700 ring-mark-400/40',
		error: 'bg-rose-50 text-rose-700 ring-rose-200'
	} as const;
</script>

<PageHeader title="นำเข้าจาก Excel" subtitle="เพิ่มหรืออัปเดตข้อมูลทีละมากๆ จากไฟล์ .xlsx — ดูตัวอย่างก่อนนำเข้าทุกครั้ง ระบบไม่ลบข้อมูลเดิม" />

<div class="mb-5 flex w-fit gap-1 rounded-lg bg-slate-100 p-1" role="tablist" aria-label="ประเภทข้อมูล">
	{#each [['students', 'รายชื่อนักเรียน'], ['subjects', 'รายวิชา']] as [k, label]}
		<button
			role="tab"
			aria-selected={kind === k}
			onclick={() => switchKind(k as Kind)}
			class="rounded-md px-4 py-1.5 text-[13px] {kind === k ? 'bg-white font-medium text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">{label}</button
		>
	{/each}
</div>

<div class="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
	<!-- Steps (side by side until xl, then a column next to the preview) -->
	<div class="grid content-start gap-5 md:grid-cols-2 xl:grid-cols-1">
		<section class="card p-5">
			<h2 class="text-[15px] font-semibold">1. เตรียมไฟล์</h2>
			{#if kind === 'students'}
				<p class="mt-2 text-[13px] leading-relaxed text-slate-600">
					คอลัมน์: <b>ห้อง</b>, เลขที่, <b>รหัสนักเรียน</b>, คำนำหน้า, <b>ชื่อ</b>, <b>นามสกุล</b> — หรือใช้คอลัมน์เดียว "ชื่อ-สกุล" (เช่น นายสมชาย ใจดี) ก็ได้
				</p>
				<ul class="mt-2 list-disc space-y-1 pl-5 text-[12px] text-slate-500">
					<li>ห้องต้องมีอยู่ในระบบแล้ว เขียน "ม.4/1" หรือ "4/1" ก็ได้</li>
					<li>รหัสนักเรียนที่มีอยู่แล้ว = อัปเดตข้อมูล (ย้ายห้องได้)</li>
					<li>ไม่มีเลขที่ = เรียงให้ตามลำดับในไฟล์</li>
				</ul>
			{:else}
				<p class="mt-2 text-[13px] leading-relaxed text-slate-600">คอลัมน์: ระดับชั้น (ม.1–ม.6), <b>รหัสวิชา</b>, <b>ชื่อวิชา</b></p>
				<ul class="mt-2 list-disc space-y-1 pl-5 text-[12px] text-slate-500">
					<li>รหัสวิชาที่มีแล้วในชั้นเดียวกัน = อัปเดตชื่อวิชา</li>
					<li>ไม่มีคอลัมน์ระดับชั้น = ใช้ชั้นที่เลือกด้านล่าง</li>
				</ul>
			{/if}
			<button class="btn-ghost mt-4 w-full" onclick={downloadTemplate}><Download size={15} />ดาวน์โหลดไฟล์ตัวอย่าง</button>
		</section>

		<section class="card p-5">
			<h2 class="text-[15px] font-semibold">2. เลือกไฟล์</h2>
			<label
				class="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-brand-200 hover:bg-brand-50/40"
				ondragover={(e) => e.preventDefault()}
				ondrop={(e) => {
					e.preventDefault();
					onFile(e.dataTransfer?.files[0]);
				}}
			>
				<FileSpreadsheet size={26} class="text-brand-500" />
				<span class="text-[13px] text-slate-700">{fileName || 'คลิกเพื่อเลือก หรือวางไฟล์ .xlsx ที่นี่'}</span>
				<input bind:this={fileInput} type="file" accept=".xlsx" class="sr-only" onchange={(e) => onFile(e.currentTarget.files?.[0])} />
			</label>
			{#if kind === 'subjects'}
				<label class="label mt-4" for="fg">ระดับชั้น (ใช้เมื่อไฟล์ไม่มีคอลัมน์ระดับชั้น)</label>
				<select id="fg" class="input" bind:value={fallbackGrade}>
					{#each [1, 2, 3, 4, 5, 6] as g}<option value={g}>ม.{g}</option>{/each}
				</select>
			{/if}
		</section>

		{#if result}
			<section class="card border-emerald-200 bg-emerald-50/50 p-5 text-[13px] text-emerald-800" role="status">
				<p class="font-semibold">นำเข้าเรียบร้อย</p>
				<p class="mt-1">{`เพิ่มใหม่ ${result.created} · อัปเดต ${result.updated}`}{result.skipped ? ` · ข้าม ${result.skipped} แถวที่ผิดพลาด` : ''}</p>
			</section>
		{/if}
	</div>

	<!-- Preview -->
	<section class="card min-w-0 overflow-hidden">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
			<h2 class="text-[15px] font-semibold">3. ตรวจสอบแล้วนำเข้า</h2>
			{#if rows.length}
				<div class="flex flex-wrap items-center gap-1.5 text-[12px]">
					<span class="chip whitespace-nowrap {STATUS_TONE.new}">ใหม่ {counts.new}</span>
					<span class="chip whitespace-nowrap {STATUS_TONE.update}">อัปเดต {counts.update}</span>
					{#if counts.move}<span class="chip whitespace-nowrap {STATUS_TONE.move}">ย้ายห้อง {counts.move}</span>{/if}
					{#if counts.error}<span class="chip whitespace-nowrap {STATUS_TONE.error}">ผิดพลาด {counts.error}</span>{/if}
				</div>
			{/if}
		</div>

		{#if readError || parsed?.error}
			<p class="m-5 flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700" role="alert">
				<CircleAlert size={16} class="mt-0.5 shrink-0" />{readError || parsed?.error}
			</p>
		{:else if !rows.length}
			<p class="px-5 py-16 text-center text-[13px] text-slate-500">เลือกไฟล์เพื่อดูตัวอย่างข้อมูลก่อนนำเข้า</p>
		{:else}
			{#if subjects?.usedFallbackGrade}
				<p class="mx-5 mt-4 rounded-lg bg-mark-50 px-3 py-2 text-[12px] text-mark-700">ไฟล์ไม่มีคอลัมน์ระดับชั้น — ใช้ ม.{fallbackGrade} กับทุกแถว</p>
			{/if}
			<div class="flex items-center justify-between gap-3 px-5 py-3">
				<label class="flex items-center gap-2 text-[12px] text-slate-600">
					<input type="checkbox" bind:checked={onlyProblems} class="size-4 accent-brand-600" />แสดงเฉพาะแถวที่ต้องตรวจ (ผิดพลาด / ย้ายห้อง)
				</label>
				<span class="text-[12px] text-slate-400">{rows.length} แถว{#if shown.length < (onlyProblems ? counts.error + counts.move : rows.length)} · แสดง {shown.length} แถวแรก{/if}</span>
			</div>
			<div class="max-h-[520px] overflow-auto border-t border-line">
				<table class="w-full">
					<thead class="sticky top-0 bg-white">
						<tr>
							<th class="th w-14">แถว</th>
							<th class="th w-24">สถานะ</th>
							{#if kind === 'students'}
								<th class="th">ห้อง</th><th class="th whitespace-nowrap">เลขที่</th><th class="th">รหัส</th><th class="th">ชื่อ - สกุล</th>
							{:else}
								<th class="th">ชั้น</th><th class="th">รหัสวิชา</th><th class="th">ชื่อวิชา</th>
							{/if}
						</tr>
					</thead>
					<tbody class="divide-y divide-line">
						{#each shown as r (r.line)}
							<tr class={r.status === 'error' ? 'bg-rose-50/50' : ''}>
								<td class="td mono text-slate-400">{r.line}</td>
								<td class="td"><span class="chip whitespace-nowrap {STATUS_TONE[r.status]}">{STATUS_LABEL[r.status]}</span></td>
								{#if 'roomName' in r}
									<td class="td whitespace-nowrap">{r.roomName || '—'}</td>
									<td class="td mono">{r.number}</td>
									<td class="td mono">{r.code || '—'}</td>
									<td class="td min-w-48">{r.prefix}{r.firstName} {r.lastName}</td>
								{:else}
									<td class="td">{r.grade ? `ม.${r.grade}` : '—'}</td>
									<td class="td mono">{r.code || '—'}</td>
									<td class="td">{r.name || '—'}</td>
								{/if}
							</tr>
							{#if r.errors.length}
								<tr class="bg-rose-50/50"><td></td><td colspan="5" class="px-4 pb-2.5 text-[12px] text-rose-700">{r.errors.join(' · ')}</td></tr>
							{/if}
						{/each}
					</tbody>
				</table>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
				<p class="text-[12px] text-slate-500">
					{#if counts.error}แถวที่ผิดพลาดจะถูกข้าม — แก้ในไฟล์แล้วเลือกไฟล์ใหม่ได้{:else}ข้อมูลพร้อมนำเข้าทั้งหมด{/if}
				</p>
				<div class="flex gap-2">
					<button class="btn-ghost" onclick={reset} disabled={busy}>ยกเลิก</button>
					<button class="btn-primary" onclick={runImport} disabled={busy || valid === 0}>
						{#if busy}<LoaderCircle size={15} class="animate-spin" />{:else}<Upload size={15} />{/if}{counts.error ? `นำเข้า ${valid} แถว (ข้าม ${counts.error})` : `นำเข้า ${valid} แถว`}
					</button>
				</div>
			</div>
		{/if}
	</section>
</div>
