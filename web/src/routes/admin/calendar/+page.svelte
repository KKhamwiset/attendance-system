<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import type { AcademicTerm, PromotionPreview, SchoolHoliday } from '#lib/types.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { refreshDirectory } from '#lib/stores/app-data.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { ArrowRight, CalendarOff, CalendarRange, Check, GraduationCap, LoaderCircle, Pencil, Plus, Trash2 } from '@lucide/svelte';

	const currentBuddhistYear = new Date().getFullYear() + 543;

	function defaultTermDates(buddhistYear: number, semester: number) {
		const ceYear = buddhistYear - 543;
		if (semester === 1) {
			return { startDate: `${ceYear}-05-16`, endDate: `${ceYear}-10-15` };
		}
		if (semester === 2) {
			return { startDate: `${ceYear}-11-01`, endDate: `${ceYear + 1}-03-31` };
		}
		return { startDate: `${ceYear + 1}-04-01`, endDate: `${ceYear + 1}-05-10` };
	}

	function formatShortThaiDate(dateKey: string) {
		return fromDateKey(dateKey).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
	}

	// ----- Academic Terms -----
	let isTermModalOpen = $state(false);
	let editingTermId = $state<string | null>(null);
	let termForm = $state({
		year: currentBuddhistYear,
		semester: 1,
		name: '',
		...defaultTermDates(currentBuddhistYear, 1),
		isActive: true
	});
	let termError = $state('');

	function openAddTerm() {
		editingTermId = null;
		const nowMonth = new Date().getMonth() + 1;
		const inferredSemester = nowMonth >= 5 && nowMonth <= 10 ? 1 : 2;
		const inferredYear = nowMonth <= 3 ? currentBuddhistYear - 1 : currentBuddhistYear;
		const defaultYear = academicStore.activeTerm?.year ?? inferredYear;
		const defaultSemester = academicStore.activeTerm ? (academicStore.activeTerm.semester === 1 ? 2 : 1) : inferredSemester;
		const dates = defaultTermDates(defaultYear, defaultSemester);
		termForm = {
			year: defaultYear,
			semester: defaultSemester,
			name: `ภาคเรียนที่ ${defaultSemester}/${defaultYear}`,
			startDate: dates.startDate,
			endDate: dates.endDate,
			isActive: academicStore.terms.length === 0
		};
		termError = '';
		isTermModalOpen = true;
	}

	function openEditTerm(term: AcademicTerm) {
		editingTermId = term.id;
		termForm = {
			year: term.year,
			semester: term.semester,
			name: term.name,
			startDate: term.startDate,
			endDate: term.endDate,
			isActive: term.isActive
		};
		termError = '';
		isTermModalOpen = true;
	}

	async function saveTerm() {
		termError = '';
		if (!termForm.startDate || !termForm.endDate) {
			termError = 'กรุณาเลือกวันเปิดและวันปิดภาคเรียน';
			return;
		}
		if (termForm.startDate > termForm.endDate) {
			termError = 'วันเปิดภาคเรียนต้องไม่หลังวันปิดภาคเรียน';
			return;
		}
		const payload = {
			year: Number(termForm.year),
			semester: Number(termForm.semester),
			name: termForm.name.trim() || `ภาคเรียนที่ ${termForm.semester}/${termForm.year}`,
			startDate: termForm.startDate,
			endDate: termForm.endDate,
			isActive: termForm.isActive
		};
		const action = editingTermId
			? () => academicStore.updateTerm(editingTermId!, payload)
			: () => academicStore.createTerm(payload);
		const message = editingTermId ? `บันทึก${payload.name}แล้ว` : `เพิ่ม${payload.name}แล้ว`;
		if (await toastStore.runAction(action, message)) {
			isTermModalOpen = false;
		}
	}

	async function activateTerm(term: AcademicTerm) {
		await toastStore.runAction(() => academicStore.updateTerm(term.id, { isActive: true }), `ตั้ง ${term.name} เป็นภาคเรียนปัจจุบันแล้ว`);
	}

	let termToDelete = $state<AcademicTerm | null>(null);
	let isDeleteTermOpen = $state(false);
	async function confirmDeleteTerm() {
		const term = termToDelete;
		if (!term) {
			return;
		}
		if (await toastStore.runAction(() => academicStore.deleteTerm(term.id), `ลบ${term.name}แล้ว`, `กำลังลบ${term.name}...`)) {
			isDeleteTermOpen = false;
		}
	}

	// ----- School Holidays -----
	let holidayDate = $state(TODAY_KEY);
	let holidayName = $state('');
	let holidayError = $state('');

	async function submitHoliday(event: SubmitEvent) {
		event.preventDefault();
		holidayError = '';
		if (!holidayDate || !holidayName.trim()) {
			holidayError = 'กรุณาเลือกวันที่และกรอกชื่อวันหยุด';
			return;
		}
		const name = holidayName.trim();
		if (await toastStore.runAction(() => academicStore.addHoliday(holidayDate, name), `เพิ่มวันหยุด ${name} แล้ว`)) {
			holidayName = '';
		}
	}

	async function removeHoliday(holiday: SchoolHoliday) {
		await toastStore.runAction(() => academicStore.deleteHoliday(holiday.id), `ลบวันหยุด ${holiday.name} แล้ว`, 'กำลังลบวันหยุด...');
	}

	// ----- End-of-Year Promotion -----
	let promotionPreview = $state<PromotionPreview | null>(null);
	let isLoadingPreview = $state(false);
	let isPromoteModalOpen = $state(false);
	let promotionYear = $state(currentBuddhistYear);

	async function loadPromotionPreview() {
		isLoadingPreview = true;
		try {
			promotionPreview = await academicStore.previewPromotion();
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isLoadingPreview = false;
		}
	}

	async function openPromotionModal() {
		promotionYear = academicStore.activeTerm?.year ?? currentBuddhistYear;
		isPromoteModalOpen = true;
		await loadPromotionPreview();
	}

	async function confirmPromotion() {
		const year = Number(promotionYear);
		let summaryMessage = `เลื่อนชั้นปีการศึกษา ${year} สำเร็จ`;
		const isDone = await toastStore.withBusy(async () => {
			try {
				const result = await academicStore.runPromotion(year);
				await refreshDirectory(true);
				const summary = [
					...(result.promotedCount ? [`เลื่อนชั้น ${result.promotedCount} คน`] : []),
					...(result.graduatedCount ? [`จบ ม.6 จำนวน ${result.graduatedCount} คน`] : [])
				].join(' · ');
				summaryMessage = `เลื่อนชั้นปีการศึกษา ${year} สำเร็จ: ${summary}`;
				toastStore.show(summaryMessage);
				return true;
			} catch (error) {
				toastStore.show((error as Error).message, 'error');
				return false;
			}
		}, 'กำลังดำเนินการเลื่อนชั้นเรียน...');
		if (isDone) {
			isPromoteModalOpen = false;
			promotionPreview = null;
		}
	}
</script>

<svelte:head><title>ภาคเรียนและวันหยุด · ผู้ดูแลระบบ</title></svelte:head>

<PageHeader title="ภาคเรียนและวันหยุด" subtitle="กำหนดช่วงเปิด–ปิดภาคเรียน วันหยุดโรงเรียน (ไม่นับเป็นวันค้างเช็ค) และเลื่อนชั้นเรียนสิ้นปีการศึกษา">
	{#snippet actions()}
		<Button variant="outline" onclick={openPromotionModal}><GraduationCap size={17} />เลื่อนชั้นสิ้นปี</Button>
		<Button onclick={openAddTerm}><Plus size={17} />เพิ่มภาคเรียน</Button>
	{/snippet}
</PageHeader>

<div class="grid gap-6 lg:grid-cols-2">
	<!-- Academic Terms -->
	<section class="card overflow-hidden">
		<div class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
			<div>
				<h2 class="text-lead font-semibold">ภาคเรียน / ปีการศึกษา</h2>
				<p class="mt-0.5 text-small text-ink-faint">ใช้เป็นช่วงวันที่เริ่มต้นสำหรับการคำนวณสถิติและแจ้งเตือน มส.</p>
			</div>
			<CalendarRange size={20} class="shrink-0 text-ink-faint" />
		</div>
		<div class="overflow-x-auto">
			<Table.Root class="w-full">
				<Table.Header>
					<Table.Row>
						<Table.Head>ภาคเรียน</Table.Head>
						<Table.Head>ช่วงวันที่</Table.Head>
						<Table.Head class="text-right">จัดการ</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each academicStore.terms as term (term.id)}
						<Table.Row class="border-t border-line hover:bg-page/60">
							<Table.Cell>
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium text-ink">{term.name}</span>
									{#if term.isActive}
										<Badge><Check size={12} class="text-present" />ปัจจุบัน</Badge>
									{/if}
								</div>
							</Table.Cell>
							<Table.Cell class="text-small whitespace-nowrap text-ink-soft">
								{formatShortThaiDate(term.startDate)} – {formatShortThaiDate(term.endDate)}
							</Table.Cell>
							<Table.Cell>
								<div class="flex justify-end gap-1.5">
									{#if !term.isActive}
										<Button variant="row" onclick={() => activateTerm(term)}>ใช้ภาคนี้</Button>
									{/if}
									<Button variant="row" onclick={() => openEditTerm(term)} aria-label="แก้ไข{term.name}">
										<Pencil size={14} />
									</Button>
									<Button
										variant="row-destructive"
										onclick={() => {
											termToDelete = term;
											isDeleteTermOpen = true;
										}}
										aria-label="ลบ{term.name}"
									>
										<Trash2 size={14} />
									</Button>
								</div>
							</Table.Cell>
						</Table.Row>
					{:else}
						<Table.Row>
							<Table.Cell variant="plain" colspan={3} class="px-5 py-10 text-center text-body text-ink-faint">
								ยังไม่ได้กำหนดภาคเรียน — กด "เพิ่มภาคเรียน" ด้านบนเพื่อเริ่มต้น
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	</section>

	<!-- School Holidays -->
	<section class="card overflow-hidden">
		<div class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
			<div>
				<h2 class="text-lead font-semibold">ปฏิทินวันหยุดโรงเรียน</h2>
				<p class="mt-0.5 text-small text-ink-faint">วันหยุดนักขัตฤกษ์หรือวันปิดเรียนพิเศษ — ระบบจะไม่ขึ้นค้างเช็คในวันนี้</p>
			</div>
			<CalendarOff size={20} class="shrink-0 text-ink-faint" />
		</div>
		<form class="flex flex-wrap items-end gap-2.5 border-b border-line bg-page/40 px-5 py-3.5" onsubmit={submitHoliday}>
			<div>
				<Label for="holiday-date">วันที่</Label>
				<DatePicker bind:value={holidayDate} max="2035-12-31" label="วันที่หยุด" />
			</div>
			<div class="min-w-44 flex-1">
				<Label for="holiday-name">ชื่อวันหยุด</Label>
				<Input id="holiday-name" placeholder="เช่น วันรัฐธรรมนูญ" maxlength={150} bind:value={holidayName} />
			</div>
			<Button type="submit"><Plus size={16} />เพิ่มวันหยุด</Button>
			{#if holidayError}
				<Alert class="w-full">{holidayError}</Alert>
			{/if}
		</form>
		<div class="max-h-96 overflow-auto">
			<Table.Root class="w-full">
				<Table.Header>
					<Table.Row>
						<Table.Head>วันที่</Table.Head>
						<Table.Head>วันหยุด</Table.Head>
						<Table.Head class="text-right">ลบ</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each academicStore.holidays as holiday (holiday.id)}
						<Table.Row class="border-t border-line hover:bg-page/60">
							<Table.Cell class="text-small whitespace-nowrap text-ink-soft">{formatThaiDate(fromDateKey(holiday.date))}</Table.Cell>
							<Table.Cell class="font-medium text-ink">{holiday.name}</Table.Cell>
							<Table.Cell class="text-right">
								<Button variant="row-destructive" onclick={() => removeHoliday(holiday)} aria-label="ลบวันหยุด {holiday.name}">
									<Trash2 size={14} />
								</Button>
							</Table.Cell>
						</Table.Row>
					{:else}
						<Table.Row>
							<Table.Cell variant="plain" colspan={3} class="px-5 py-10 text-center text-body text-ink-faint">
								ยังไม่มีวันหยุดที่ตั้งไว้
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
	</section>
</div>

<!-- Add / Edit Term Modal -->
<Modal bind:open={isTermModalOpen} title={editingTermId ? 'แก้ไขภาคเรียน' : 'เพิ่มภาคเรียน'}>
	<div class="grid gap-4 sm:grid-cols-2">
		<div>
			<Label for="term-year">ปีการศึกษา (พ.ศ.)</Label>
			<Input id="term-year" type="number" min={2500} max={2700} bind:value={termForm.year} />
		</div>
		<div>
			<Label for="term-semester">ภาคเรียนที่</Label>
			<Input id="term-semester" type="number" min={1} max={3} bind:value={termForm.semester} />
		</div>
		<div class="sm:col-span-2">
			<Label for="term-name">ชื่อที่แสดง</Label>
			<Input id="term-name" placeholder="เช่น ภาคเรียนที่ 1/2569" maxlength={100} bind:value={termForm.name} />
		</div>
		<div>
			<Label for="term-start">วันเปิดภาคเรียน</Label>
			<DatePicker bind:value={termForm.startDate} max="2035-12-31" label="วันเปิดภาคเรียน" />
		</div>
		<div>
			<Label for="term-end">วันปิดภาคเรียน</Label>
			<DatePicker bind:value={termForm.endDate} min={termForm.startDate} max="2035-12-31" label="วันปิดภาคเรียน" />
		</div>
		<label class="flex cursor-pointer items-center gap-2 text-body sm:col-span-2">
			<Checkbox bind:checked={termForm.isActive} />
			<span>ตั้งเป็นภาคเรียนปัจจุบัน</span>
		</label>
	</div>
	{#if termError}
		<Alert class="mt-4">{termError}</Alert>
	{/if}
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isTermModalOpen = false)}>ยกเลิก</Button>
		<Button onclick={saveTerm}>บันทึก</Button>
	{/snippet}
</Modal>

<!-- Delete Term Modal -->
<Modal bind:open={isDeleteTermOpen} title="ลบ{termToDelete?.name ?? 'ภาคเรียน'}">
	<p class="text-body text-ink-soft">ต้องการลบ {termToDelete?.name} ใช่หรือไม่? (ข้อมูลการเช็คชื่อทั้งหมดยังคงอยู่)</p>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (isDeleteTermOpen = false)}>ยกเลิก</Button>
		<Button variant="destructive" onclick={confirmDeleteTerm}>ลบภาคเรียน</Button>
	{/snippet}
</Modal>

<!-- End-of-Year Promotion Modal -->
<Modal bind:open={isPromoteModalOpen} title="เลื่อนชั้นเรียนสิ้นปีการศึกษา" size="lg">
	<p class="text-body text-ink-soft">
		ระบบจะย้ายนักเรียนที่กำลังศึกษาจาก <b>ม.1 → ม.2</b>, …, <b>ม.5 → ม.6</b> ตามห้องคู่กัน และเปลี่ยนสถานะนักเรียน <b>ม.6</b> เป็น
		<b>จบการศึกษา</b> โดยเก็บประวัติการเช็คชื่อทั้งหมดไว้ครบถ้วน
	</p>

	<div class="mt-4 max-w-xs">
		<Label for="promote-year">ปีการศึกษาที่จบ (พ.ศ.)</Label>
		<Input id="promote-year" type="number" min={2500} max={2700} bind:value={promotionYear} />
	</div>

	<div class="mt-4">
		{#if isLoadingPreview}
			<div class="flex items-center justify-center gap-2 py-8 text-body text-ink-faint">
				<LoaderCircle size={18} class="animate-spin" />กำลังคำนวณจำนวนนักเรียน...
			</div>
		{:else if promotionPreview}
			{#if promotionPreview.byGrade.length === 0}
				<p class="rounded-lg border border-line bg-page/60 px-4 py-6 text-center text-body text-ink-faint">
					ไม่มีนักเรียนที่กำลังศึกษาสำหรับเลื่อนชั้น
				</p>
			{:else}
				<div class="overflow-hidden rounded-xl border border-line">
					<Table.Root class="w-full">
						<Table.Header>
							<Table.Row>
								<Table.Head>การเลื่อนชั้น</Table.Head>
								<Table.Head class="text-right">จำนวนห้อง</Table.Head>
								<Table.Head class="text-right">นักเรียน</Table.Head>
							</Table.Row>
						</Table.Header>
						<Table.Body>
							{#each promotionPreview.byGrade as row (row.fromGrade)}
								<Table.Row class="border-t border-line">
									<Table.Cell class="font-medium text-ink">
										<span class="inline-flex items-center gap-2">
											ม.{row.fromGrade}
											<ArrowRight size={14} class="text-ink-faint" />
											{#if row.toGrade !== null}
												ม.{row.toGrade}
											{:else}
												<Badge>จบการศึกษา</Badge>
											{/if}
										</span>
									</Table.Cell>
									<Table.Cell class="text-right tabular-nums text-ink-soft">{row.roomCount} ห้อง</Table.Cell>
									<Table.Cell class="text-right font-medium tabular-nums text-ink">{row.studentCount} คน</Table.Cell>
								</Table.Row>
							{/each}
						</Table.Body>
					</Table.Root>
				</div>
				{#if promotionPreview.roomsToCreate.length}
					<p class="mt-3 rounded-lg bg-mark-50 px-3.5 py-2 text-small text-ink">
						ห้องที่จะถูกสร้างใหม่โดยอัตโนมัติ: <b>{promotionPreview.roomsToCreate.join(', ')}</b>
					</p>
				{/if}
			{/if}
		{/if}
	</div>

	{#snippet footer()}
		<Button variant="outline" onclick={() => (isPromoteModalOpen = false)}>ยกเลิก</Button>
		<Button
			variant="destructive"
			onclick={confirmPromotion}
			disabled={isLoadingPreview || !promotionPreview || promotionPreview.promotingCount + promotionPreview.graduatingCount === 0}
		>
			<GraduationCap size={16} />ยืนยันเลื่อนชั้นทั้งหมด
		</Button>
	{/snippet}
</Modal>
