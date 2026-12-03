<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { Status } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import {
		HOMEROOM_SUBJECT_CODE,
		STATUS,
		formatPeriodLabel,
		formatPeriodShortLabel,
		getFullName,
		isHomeroomPeriod
	} from '#lib/utils/attendance.js';
	import { TODAY, formatThaiDate } from '#lib/utils/date.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import StatusBar from '#lib/components/ui/StatusBar.svelte';
	import SessionPhotoModal from '#lib/components/report/SessionPhotoModal.svelte';
	import { ArrowLeft, Camera, CheckCheck, Save, CircleCheck, CircleAlert, Clock, MapPin, Trash2, Users, Link2, LoaderCircle } from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const SELECTED_STATUS_CLASS: Record<Status, string> = {
		present: 'bg-present-100 text-present-ink ring-2 ring-present ring-inset font-semibold',
		late: 'bg-late-100 text-late-ink ring-2 ring-late ring-inset font-semibold',
		absent: 'bg-absent-100 text-absent-ink ring-2 ring-absent ring-inset font-semibold',
		leave: 'bg-leave-100 text-leave-ink ring-2 ring-leave ring-inset font-semibold'
	};
	const ROW_TINT_CLASS: Partial<Record<Status, string>> = { absent: 'bg-absent-50/70', late: 'bg-late-50/70', leave: 'bg-leave-50/70' };
	const currentPeriodNumber = academicStore.getCurrentPeriod();

	const classroomId = $derived(page.url.searchParams.get('room') ?? '');
	const classroom = $derived(classroomStore.getById(classroomId));
	const roster = $derived(classroom ? studentStore.getByClassroom(classroom.id) : []);

	// Default period (no ?period): the one running now, else the first not yet checked. Picked once so saving doesn't jump.
	const defaultPeriodNumber = (() => {
		const roomFromUrl = page.url.searchParams.get('room') ?? '';
		return (
			currentPeriodNumber ??
			academicStore.periods.find((period) => !attendanceStore.getSession(roomFromUrl, period.number))?.number ??
			academicStore.periods[0]?.number ??
			1
		);
	})();
	const selectedPeriodNumber = $derived.by(() => {
		const rawPeriod = page.url.searchParams.get('period');
		if (rawPeriod !== null && rawPeriod !== '') {
			const parsed = Number(rawPeriod);
			if (Number.isInteger(parsed)) {
				return parsed;
			}
		}
		return defaultPeriodNumber;
	});
	const isHomeroom = $derived(isHomeroomPeriod(selectedPeriodNumber));
	const sortedPeriods = $derived([...academicStore.periods].sort((first, second) => first.number - second.number));
	const selectedPeriodIndex = $derived(sortedPeriods.findIndex((period) => period.number === selectedPeriodNumber));
	const selectedPeriod = $derived(selectedPeriodIndex >= 0 ? sortedPeriods[selectedPeriodIndex] : academicStore.getPeriod(selectedPeriodNumber));
	const nextPeriod = $derived(!isHomeroom && selectedPeriodIndex >= 0 ? sortedPeriods[selectedPeriodIndex + 1] : undefined);
	const savedSession = $derived(classroom ? attendanceStore.getSession(classroom.id, selectedPeriodNumber) : undefined);
	const nextSavedSession = $derived(classroom && nextPeriod ? attendanceStore.getSession(classroom.id, nextPeriod.number) : undefined);

	let statusByStudentId = $state<Record<string, Status>>({});
	let subjectCode = $state('');
	let hasUnsavedChanges = $state(false);
	let isDoublePeriod = $state(false);
	let photoFileInput = $state<HTMLInputElement>();
	let pendingPhotoFile = $state<File | null>(null);
	let pendingPhotoUrl = $state<string | null>(null);
	let isRemovingSavedPhoto = $state(false);
	let savedPhotoThumbUrl = $state<string | null>(null);
	let isLoadingSavedPhoto = $state(false);
	let isPhotoModalOpen = $state(false);

	function clearPendingPhoto() {
		if (pendingPhotoUrl) {
			URL.revokeObjectURL(pendingPhotoUrl);
		}
		pendingPhotoFile = null;
		pendingPhotoUrl = null;
		if (photoFileInput) {
			photoFileInput.value = '';
		}
	}

	function handlePhotoSelected(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) {
			return;
		}
		clearPendingPhoto();
		pendingPhotoFile = file;
		pendingPhotoUrl = URL.createObjectURL(file);
		isRemovingSavedPhoto = false;
		hasUnsavedChanges = true;
	}

	function handleRemovePhoto() {
		if (pendingPhotoFile) {
			clearPendingPhoto();
			if (!savedSession?.hasPhoto) {
				isRemovingSavedPhoto = false;
			}
			return;
		}
		if (savedSession?.hasPhoto) {
			isRemovingSavedPhoto = true;
			hasUnsavedChanges = true;
		}
	}

	// Load the saved session (or default everyone to present) whenever room/period changes.
	$effect(() => {
		const savedStatuses = savedSession?.records ?? {};
		const nextStatuses: Record<string, Status> = {};
		for (const student of roster) {
			nextStatuses[student.id] = savedStatuses[student.id] ?? 'present';
		}
		statusByStudentId = nextStatuses;
		subjectCode = savedSession?.subjectCode ?? (isHomeroom ? HOMEROOM_SUBJECT_CODE : '');
		hasUnsavedChanges = false;
		isDoublePeriod = false;
		isRemovingSavedPhoto = false;
		clearPendingPhoto();
	});

	// Fetch thumbnail for an already-saved session photo (auth-protected blob).
	$effect(() => {
		const sessionId = savedSession?.hasPhoto && !isRemovingSavedPhoto && !pendingPhotoUrl ? savedSession.id : null;
		if (!sessionId) {
			savedPhotoThumbUrl = null;
			isLoadingSavedPhoto = false;
			return;
		}
		const _version = attendanceStore.photoVersions[sessionId] ?? 0;
		void _version;

		const controller = new AbortController();
		let objectUrl: string | null = null;
		isLoadingSavedPhoto = true;
		attendanceStore
			.fetchPhotoBlob(sessionId, controller.signal)
			.then((blob) => {
				if (controller.signal.aborted) {
					return;
				}
				objectUrl = URL.createObjectURL(blob);
				savedPhotoThumbUrl = objectUrl;
			})
			.catch(() => {
				if (!controller.signal.aborted) {
					savedPhotoThumbUrl = null;
				}
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					isLoadingSavedPhoto = false;
				}
			});
		return () => {
			controller.abort();
			if (objectUrl) {
				URL.revokeObjectURL(objectUrl);
			}
		};
	});

	const activePhotoPreviewUrl = $derived(pendingPhotoUrl || savedPhotoThumbUrl);
	const hasActivePhoto = $derived(Boolean(pendingPhotoFile) || (Boolean(savedSession?.hasPhoto) && !isRemovingSavedPhoto));

	const statusCounts = $derived.by(() => {
		const counts: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
		for (const status of Object.values(statusByStudentId)) counts[status]++;
		return counts;
	});

	// Subject suggestions come from the room's grade (admin keeps the list); typing filters by code or name.
	const gradeSubjects = $derived(classroom ? academicStore.getSubjectsForGrade(classroom.grade) : []);
	const matchedSubject = $derived(classroom ? academicStore.findSubjectByCode(classroom.grade, subjectCode) : undefined);
	const suggestedSubjects = $derived.by(() => {
		const searchText = subjectCode.trim().toLowerCase();
		return searchText
			? gradeSubjects.filter((subject) => subject.code.toLowerCase().includes(searchText) || subject.name.toLowerCase().includes(searchText))
			: gradeSubjects;
	});
	function selectSubject(code: string) {
		subjectCode = code;
		hasUnsavedChanges = true;
	}

	function selectPeriod(periodNumber: number) {
		if (periodNumber === selectedPeriodNumber) {
			return;
		}
		if (hasUnsavedChanges && !confirm('มีการแก้ไขที่ยังไม่บันทึก ต้องการเปลี่ยนคาบหรือไม่?')) {
			return;
		}
		goto(`/teacher/attendance?room=${classroomId}&period=${periodNumber}`, { replaceState: true });
	}
	function setStudentStatus(studentId: string, status: Status) {
		statusByStudentId[studentId] = status;
		hasUnsavedChanges = true;
	}
	function markAllPresent() {
		for (const student of roster) statusByStudentId[student.id] = 'present';
		hasUnsavedChanges = true;
	}
	let isSaving = $state(false);
	async function saveAttendance() {
		if (!classroom) {
			return;
		}
		const effectiveSubjectCode = isHomeroom ? HOMEROOM_SUBJECT_CODE : subjectCode.trim();
		if (!effectiveSubjectCode) {
			return toastStore.show('กรุณากรอกรหัสวิชา', 'error');
		}
		const classroomToSave = classroom;
		const periodNumber = selectedPeriodNumber;
		const pairedNextPeriod = isDoublePeriod && !isHomeroom ? nextPeriod : undefined;
		const snapshotRecords = $state.snapshot(statusByStudentId);
		const fileToUpload = pendingPhotoFile;
		const shouldRemovePhoto = isRemovingSavedPhoto && !fileToUpload;
		const periodLabel = pairedNextPeriod ? `คาบ ${periodNumber}–${pairedNextPeriod.number}` : formatPeriodLabel(periodNumber);

		isSaving = true;
		const isSaved = await toastStore.runAction(
			async () => {
				const primarySession = await attendanceStore.saveSession(classroomToSave.id, periodNumber, effectiveSubjectCode, snapshotRecords);
				const nextSession = pairedNextPeriod
					? await attendanceStore.saveSession(classroomToSave.id, pairedNextPeriod.number, effectiveSubjectCode, snapshotRecords)
					: null;

				if (fileToUpload) {
					await attendanceStore.uploadPhoto(primarySession.id, fileToUpload);
					if (nextSession) {
						await attendanceStore.uploadPhoto(nextSession.id, fileToUpload);
					}
				} else if (shouldRemovePhoto) {
					await attendanceStore.deletePhoto(primarySession.id);
					if (nextSession) {
						await attendanceStore.deletePhoto(nextSession.id);
					}
				}
			},
			`บันทึกการเช็คชื่อ ${classroomToSave.name} ${periodLabel} แล้ว`,
			fileToUpload ? `กำลังบันทึกการเช็คชื่อและอัปโหลดรูป ${periodLabel}...` : `กำลังบันทึกการเช็คชื่อ ${periodLabel}...`
		);
		if (isSaved) {
			hasUnsavedChanges = false;
			isDoublePeriod = false;
			isRemovingSavedPhoto = false;
			clearPendingPhoto();
		}
		isSaving = false;
	}
</script>

<a href="/teacher" class="back-link"><ArrowLeft size={16} />เลือกห้องอื่น</a>

{#if !classroom}
	<PageHeader title="เช็คชื่อนักเรียน" subtitle={formatThaiDate(TODAY)} />
	<div class="card p-10 text-center text-[15px] text-ink-faint">ไม่พบห้องเรียน <a href="/teacher" class="text-brand-600 hover:underline">เลือกห้อง</a></div>
{:else}
	<section class="card mx-auto max-w-4xl overflow-hidden">
		<!-- Room + period + subject code -->
		<div class="border-b border-line px-5 pt-5 pb-4">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="text-[26px] leading-tight font-semibold">ห้อง {classroom.name}</h1>
					<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-ink-faint">
						<span>{formatThaiDate(TODAY)}</span>
						<span class="flex items-center gap-1"><MapPin size={13} />{classroom.room}</span>
						<span class="flex items-center gap-1"><Users size={13} />{roster.length} คน</span>
					</p>
				</div>
				{#if savedSession && !hasUnsavedChanges}
					<span class="chip text-ink-soft"
						><CircleCheck size={13} class="shrink-0 text-present" />บันทึกแล้ว · โดย {savedSession.recordedBy ?? '—'}</span
					>
				{:else if hasUnsavedChanges}
					<span class="chip"><CircleAlert size={13} class="shrink-0 text-late" />มีการแก้ไขที่ยังไม่บันทึก</span>
				{:else}
					<span class="chip text-ink-faint"><Clock size={13} class="shrink-0 text-ink-faint" />ยังไม่เช็คคาบนี้</span>
				{/if}
			</div>

			<div class="mt-4 grid gap-4">
				<div>
					<p class="label">คาบ</p>
					<!-- on phones the strip runs edge to edge so seven periods still get thumb-sized buttons -->
					<div
						class="grid overflow-hidden rounded-lg border border-line-strong max-sm:-mx-5 max-sm:rounded-none max-sm:border-x-0"
						style="grid-template-columns: repeat({Math.max(1, sortedPeriods.length)}, minmax(0, 1fr))"
						role="radiogroup"
						aria-label="เลือกคาบ"
					>
						{#each sortedPeriods as period, index}
							{@const isChecked = !!attendanceStore.getSession(classroom.id, period.number)}
							{@const isSelected = period.number === selectedPeriodNumber}
							{@const isPairedNext = isDoublePeriod && nextPeriod?.number === period.number}
							{@const isHighlighted = isSelected || isPairedNext}
							<button
								role="radio"
								aria-checked={isSelected}
								onclick={() => selectPeriod(period.number)}
								title="{formatPeriodLabel(period.number)} ({period.start}–{period.end})"
								class="relative h-11 text-center transition-colors {index > 0 && !isPairedNext ? 'border-l border-line-strong' : ''} {isPairedNext
									? 'border-l border-white/20 bg-brand-600 text-white'
									: isSelected
										? 'bg-brand-600 text-white'
										: 'bg-white text-ink-soft hover:bg-page'}"
							>
								<span class="block text-[15px] font-semibold">{formatPeriodShortLabel(period.number)}</span>
								<span class="mono block text-[12px] {isHighlighted ? 'text-brand-100' : 'text-ink-faint'}">{period.start}</span>
								{#if isChecked}<span
										class="absolute top-1 right-1 size-1.5 rounded-full {isHighlighted ? 'bg-white' : 'bg-present'}"
										aria-hidden="true"
									></span><span class="sr-only">เช็คแล้ว</span>{/if}
								{#if period.number === currentPeriodNumber}<span
										class="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-mark-400"
										aria-hidden="true"
									></span><span class="sr-only">คาบปัจจุบัน</span>{/if}
							</button>
						{/each}
					</div>
					{#if nextPeriod}
						<div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
							<label
								class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[14px] transition-colors {isDoublePeriod
									? 'border-ink bg-mark-50 font-medium text-ink'
									: 'border-line-strong bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}"
							>
								<input type="checkbox" bind:checked={isDoublePeriod} class="size-4 accent-brand-600" />
								<Link2 size={14} class="shrink-0" />
								<span>เช็คควบคาบถัดไปด้วย (คาบ {selectedPeriodNumber}–{nextPeriod.number})</span>
							</label>
							{#if isDoublePeriod && nextSavedSession}
								<span class="chip text-ink-soft">
									<CircleAlert size={13} class="shrink-0 text-late" />คาบ {nextPeriod.number} เช็คไว้แล้ว ({nextSavedSession.subjectCode}) · จะบันทึกทับ
								</span>
							{/if}
						</div>
					{/if}
				</div>
				{#if isHomeroom}
					<div class="rounded-lg border border-line bg-page/60 px-3.5 py-2.5 text-[14px] text-ink-soft">
						เช็คชื่อช่วงเช้า (<strong class="font-semibold text-ink">โฮมรูม</strong>) — ไม่ต้องกรอกรหัสวิชา
					</div>
				{:else}
					<div>
						<label class="label" for="subject-code">รหัสวิชา</label>
						<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
							<input
								id="subject-code"
								class="input mono h-11 w-40 uppercase"
								placeholder="เช่น ค31101"
								maxlength="20"
								autocomplete="off"
								bind:value={subjectCode}
								oninput={() => (hasUnsavedChanges = true)}
							/>
							{#if matchedSubject}
								<span class="text-[16px] font-medium text-ink">{matchedSubject.name}</span>
							{:else if subjectCode.trim() && gradeSubjects.length}
								<span class="text-[14px] text-ink-faint">ไม่มีในรายวิชาของ ม.{classroom.grade} — บันทึกได้ตามที่พิมพ์</span>
							{/if}
						</div>
						{#if !matchedSubject && suggestedSubjects.length}
							<div class="mt-2 flex flex-wrap gap-1.5" aria-label="รายวิชาของ ม.{classroom.grade}">
								{#each suggestedSubjects as subject (subject.id)}
									<button
										type="button"
										class="min-h-10 rounded-md border border-line bg-white px-3 py-1.5 text-left text-[14px] max-sm:min-h-11 text-ink-soft hover:border-brand-200 hover:bg-brand-50 hover:text-brand-900"
										onclick={() => selectSubject(subject.code)}><span class="mono font-medium text-ink">{subject.code}</span> {subject.name}</button
									>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				<div>
					<p class="label">รูปประกอบการเช็คชื่อ <span class="font-normal text-ink-faint">(ไม่บังคับ · เห็นได้เฉพาะครูและผู้ดูแล)</span></p>
					<input
						bind:this={photoFileInput}
						type="file"
						accept="image/*"
						class="hidden"
						onchange={handlePhotoSelected}
					/>
					{#if hasActivePhoto}
						<div class="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-page/50 p-3">
							<button
								type="button"
								onclick={() => (isPhotoModalOpen = true)}
								class="relative flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white"
								title="กดเพื่อดูรูปเต็ม"
							>
								{#if activePhotoPreviewUrl}
									<img src={activePhotoPreviewUrl} alt="รูปประกอบการเช็คชื่อ" class="size-full object-cover" />
								{:else if isLoadingSavedPhoto}
									<LoaderCircle size={18} class="animate-spin text-ink-faint" />
								{:else}
									<Camera size={20} class="text-ink-faint" />
								{/if}
							</button>
							<div class="min-w-0 flex-1 space-y-2">
								<p class="text-[14px] font-medium text-ink">
									{#if pendingPhotoFile}
										เลือกรูปใหม่แล้ว — จะอัปโหลดตอนกดบันทึก
									{:else}
										แนบรูปไว้แล้ว (กดที่รูปเพื่อขยาย)
									{/if}
								</p>
								<div class="flex flex-wrap gap-2">
									<button type="button" class="btn-row" onclick={() => photoFileInput?.click()}>
										<Camera size={14} />เปลี่ยนรูป
									</button>
									<button type="button" class="btn-row-danger" onclick={handleRemovePhoto}>
										<Trash2 size={14} />ลบรูป
									</button>
								</div>
							</div>
						</div>
					{:else}
						<div class="flex flex-wrap items-center gap-3">
							<button type="button" class="btn-ghost" onclick={() => photoFileInput?.click()}>
								<Camera size={16} />ถ่ายรูป / แนบรูปห้องเรียน
							</button>
							{#if isRemovingSavedPhoto}
								<span class="text-[14px] text-ink-faint">จะลบรูปเดิมตอนกดบันทึก</span>
							{/if}
						</div>
					{/if}
				</div>
			</div>

			<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
				<dl class="flex gap-5">
					{#each STATUS_ORDER as status}
						<div>
							<dt class="flex items-center gap-1.5 text-[13px] text-ink-faint">
								<span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}
							</dt>
							<dd class="figure text-[26px] leading-tight {statusCounts[status] === 0 ? 'text-ink-faint' : ''}">{statusCounts[status]}</dd>
						</div>
					{/each}
				</dl>
				<button class="btn-ghost" onclick={markAllPresent}><CheckCheck size={15} />มาเรียนทุกคน</button>
			</div>
			<div class="mt-3"><StatusBar counts={statusCounts} height="h-2" /></div>
		</div>

		<!-- Roster (mobile stacked rows: full-width Thai name above 4x44px status targets) -->
		<ul class="divide-y divide-line sm:hidden">
			{#each roster as student (student.id)}
				{@const studentStatus = statusByStudentId[student.id]}
				<li class="px-4 py-3.5 transition-colors {ROW_TINT_CLASS[studentStatus] ?? ''}">
					<div class="mb-2.5 flex items-baseline gap-2.5">
						<span class="mono w-6 shrink-0 text-ink-faint">{student.number}</span>
						<span class="min-w-0 flex-1 text-[16px] font-medium text-ink">{getFullName(student)}</span>
					</div>
					<div
						class="grid grid-cols-4 overflow-hidden rounded-lg border border-line-strong bg-white"
						role="radiogroup"
						aria-label="สถานะของ {getFullName(student)}"
					>
						{#each STATUS_ORDER as status, index}
							<button
								role="radio"
								aria-checked={studentStatus === status}
								onclick={() => setStudentStatus(student.id, status)}
								class="h-11 text-[15px] font-medium transition-colors {index > 0 ? 'border-l border-line-strong' : ''} {studentStatus === status
									? SELECTED_STATUS_CLASS[status]
									: 'text-ink-faint hover:bg-page hover:text-ink'}">{STATUS[status].shortLabel}</button
							>
						{/each}
					</div>
				</li>
			{:else}
				<li class="px-5 py-10 text-center text-[15px] text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</li>
			{/each}
		</ul>

		<!-- Roster (sm+ table) -->
		<div class="hidden overflow-x-auto sm:block">
			<table class="w-full">
				<thead>
					<tr>
						<th class="th w-1 pl-5 whitespace-nowrap">เลขที่</th><th class="th hidden w-24 md:table-cell">รหัส</th><th class="th">ชื่อ - สกุล</th><th
							class="th pr-5 text-right">สถานะ</th
						>
					</tr>
				</thead>
				<tbody>
					{#each roster as student (student.id)}
						{@const studentStatus = statusByStudentId[student.id]}
						<tr class="border-b border-line transition-colors last:border-b-0 {ROW_TINT_CLASS[studentStatus] ?? 'hover:bg-page/70'}">
							<td class="td mono pl-5 text-ink-faint">{student.number}</td>
							<td class="td mono hidden text-ink-faint md:table-cell">{student.code}</td>
							<td class="td px-4 font-medium text-ink">{getFullName(student)}</td>
							<td class="td pr-5 pl-0">
								<div
									class="ml-auto flex w-fit overflow-hidden rounded-lg border border-line-strong bg-white"
									role="radiogroup"
									aria-label="สถานะของ {getFullName(student)}"
								>
									{#each STATUS_ORDER as status, index}
										<button
											role="radio"
											aria-checked={studentStatus === status}
											onclick={() => setStudentStatus(student.id, status)}
											class="h-11 min-w-14 px-3 text-[14px] font-medium transition-colors {index > 0
												? 'border-l border-line-strong'
												: ''} {studentStatus === status ? SELECTED_STATUS_CLASS[status] : 'text-ink-faint hover:bg-page hover:text-ink'}"
											>{STATUS[status].shortLabel}</button
										>
									{/each}
								</div>
							</td>
						</tr>
					{:else}
						<tr><td colspan="4" class="px-5 py-10 text-center text-[15px] text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</td></tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="sticky bottom-0 flex flex-col gap-2.5 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
			<p class="text-[14px] text-ink-faint sm:text-[15px]">
				{#if isDoublePeriod && nextPeriod}
					คาบ {selectedPeriodNumber}–{nextPeriod.number} ({selectedPeriod.start}–{nextPeriod.end})
				{:else}
					{formatPeriodLabel(selectedPeriodNumber)} ({selectedPeriod.start}–{selectedPeriod.end})
				{/if}
				· มาเรียน
				<span class="figure text-[16px] sm:text-[17px]">{statusCounts.present + statusCounts.late}</span>/{roster.length} คน
			</p>
			<button
				class="btn-primary w-full sm:w-auto"
				onclick={saveAttendance}
				disabled={isSaving || !roster.length || (!!savedSession && !hasUnsavedChanges && !isDoublePeriod)}
			>
				<Save size={15} />{isDoublePeriod && nextPeriod ? `บันทึกการเช็คชื่อ (คาบ ${selectedPeriodNumber}–${nextPeriod.number})` : 'บันทึกการเช็คชื่อ'}
			</button>
		</div>
	</section>

	<SessionPhotoModal
		bind:open={isPhotoModalOpen}
		sessionId={pendingPhotoUrl ? null : (savedSession?.id ?? null)}
		localUrl={pendingPhotoUrl}
		title="รูปประกอบการเช็คชื่อ · ห้อง {classroom.name} {formatPeriodLabel(selectedPeriodNumber)}"
		subtitle={formatThaiDate(TODAY)}
	/>
{/if}
