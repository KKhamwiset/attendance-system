<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Download, FileSpreadsheet } from '@lucide/svelte';
	import type { ImportKind, ImportResultSummary } from './import-shared.js';

	let {
		importKind,
		fileName,
		fallbackGrade = $bindable(),
		importResult,
		onSelectFile,
		onDownloadTemplate
	}: {
		importKind: ImportKind;
		fileName: string;
		fallbackGrade: number;
		importResult: ImportResultSummary | null;
		onSelectFile: (file: File | undefined) => void;
		onDownloadTemplate: () => void;
	} = $props();
</script>

<!-- Steps (side by side until xl, then a column next to the preview) -->
<div class="grid content-start gap-5 md:grid-cols-2 xl:grid-cols-1">
	<section class="card p-5">
		<h2 class="text-lead font-semibold">1. เตรียมไฟล์</h2>
		{#if importKind === 'classrooms'}
			<p class="mt-2 text-body leading-relaxed text-ink-soft">
				รองรับใบรายชื่อนักเรียนของโรงเรียน (1 ชีต = 1 ห้อง หรือหลายห้องในไฟล์เดียว) โดยอ่านชื่อห้องและครูที่ปรึกษาจากหัวชีต
			</p>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-small text-ink-faint">
				<li>ห้องหรือครูที่ปรึกษาที่ยังไม่มีในระบบ = สร้างใหม่ให้อัตโนมัติ (ครูใหม่ยังไม่มี PIN)</li>
				<li>คอลัมน์ในตาราง: ลำดับ/เลขที่, <b class="font-semibold">เลขประจำตัว</b>, คำนำหน้า, <b class="font-semibold">ชื่อ-สกุล</b></li>
				<li>รหัสนักเรียนที่มีอยู่แล้ว = อัปเดตข้อมูล (ย้ายห้องได้)</li>
			</ul>
		{:else if importKind === 'teachers'}
			<p class="mt-2 text-body leading-relaxed text-ink-soft">
				คอลัมน์: <b class="font-semibold">คำนำหน้า</b>, <b class="font-semibold">ชื่อ</b>, <b class="font-semibold">นามสกุล</b> และวิชาที่สอน (ไม่บังคับ)
			</p>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-small text-ink-faint">
				<li>สำหรับครูที่ไม่ได้เป็นครูที่ปรึกษา (ครูที่ปรึกษานำเข้าพร้อมห้องเรียนได้เลย)</li>
				<li>วิชาที่สอน: ใส่รหัสวิชา คั่นด้วยเว้นวรรคหรือจุลภาค เช่น ค21101 ค22101 — ต้องนำเข้ารายวิชาก่อน</li>
				<li>ชื่อที่มีในระบบแล้ว = อัปเดต · ช่องวิชาที่สอนว่าง = คงวิชาเดิมไว้</li>
				<li>ครูใหม่ยังไม่มี PIN — ตั้งได้ที่หน้าจัดการครู</li>
			</ul>
		{:else if importKind === 'periods'}
			<p class="mt-2 text-body leading-relaxed text-ink-soft">
				คอลัมน์: <b class="font-semibold">คาบ</b>, <b class="font-semibold">เวลาเริ่ม</b>, <b class="font-semibold">เวลาสิ้นสุด</b> (เช่น 08:30)
			</p>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-small text-ink-faint">
				<li>คาบที่มีอยู่แล้ว = แก้เวลา · คาบใหม่ = เพิ่ม</li>
				<li>คาบที่ไม่อยู่ในไฟล์ยังอยู่เหมือนเดิม (ลบได้ที่หน้าคาบเรียน)</li>
				<li>เวลาแต่ละคาบห้ามทับกัน</li>
			</ul>
		{:else}
			<p class="mt-2 text-body leading-relaxed text-ink-soft">
				คอลัมน์: ระดับชั้น (ม.1–ม.6), <b class="font-semibold">รหัสวิชา</b>, <b class="font-semibold">ชื่อวิชา</b>
			</p>
			<ul class="mt-2 list-disc space-y-1 pl-5 text-small text-ink-faint">
				<li>รหัสวิชาที่มีแล้วในชั้นเดียวกัน = อัปเดตชื่อวิชา</li>
				<li>ไม่มีคอลัมน์ระดับชั้น = ใช้ชั้นที่เลือกด้านล่าง</li>
			</ul>
		{/if}
		<Button variant="outline" class="mt-4 w-full" onclick={onDownloadTemplate}>
			<Download size={15} />ดาวน์โหลดไฟล์ตัวอย่าง
		</Button>
	</section>

	<section class="card p-5">
		<h2 class="text-lead font-semibold">2. เลือกไฟล์</h2>
		<label
			class="mt-3 flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-center hover:border-brand-200 hover:bg-brand-50/40"
			ondragover={(event) => event.preventDefault()}
			ondrop={(event) => {
				event.preventDefault();
				onSelectFile(event.dataTransfer?.files[0]);
			}}
		>
			<FileSpreadsheet size={26} class="text-brand-500" />
			<span class="text-body text-ink-soft">
				{fileName || 'คลิกเพื่อเลือก หรือวางไฟล์ .xlsx ที่นี่'}
			</span>
			<input
				type="file"
				accept=".xlsx"
				class="sr-only"
				onchange={(event) => {
					const selected = event.currentTarget.files?.[0];
					event.currentTarget.value = '';
					onSelectFile(selected);
				}}
			/>
		</label>
		{#if importKind === 'subjects'}
			<Label class="mt-4" for="fallback-grade">
				ระดับชั้น (ใช้เมื่อไฟล์ไม่มีคอลัมน์ระดับชั้น)
			</Label>
			<Select.Root type="single" value={String(fallbackGrade)} onValueChange={(grade) => (fallbackGrade = Number(grade))}>
				<Select.Trigger id="fallback-grade">ม.{fallbackGrade}</Select.Trigger>
				<Select.Content>
					{#each [1, 2, 3, 4, 5, 6] as grade}
						<Select.Item value={String(grade)} label="ม.{grade}" />
					{/each}
				</Select.Content>
			</Select.Root>
		{/if}
	</section>

	{#if importResult}
		<section class="card border-present/40 bg-present-50/60 p-5 text-body text-present-ink" role="status">
			<p class="font-semibold">นำเข้าเรียบร้อย</p>
			<p class="mt-1">
				{[
					...(importResult.classroomsCreated ? [`ห้องใหม่ ${importResult.classroomsCreated}`] : []),
					...(importResult.teachersCreated ? [`ครูใหม่ ${importResult.teachersCreated}`] : []),
					`เพิ่มใหม่ ${importResult.created}`,
					`อัปเดต ${importResult.updated}`,
					...(importResult.skipped ? [`ข้าม ${importResult.skipped} แถวที่ผิดพลาด`] : [])
				].join(' · ')}
			</p>
		</section>
	{/if}
</div>
