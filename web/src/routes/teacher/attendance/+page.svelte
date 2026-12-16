<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import type { AttendanceSession, LeaveRequest, LeaveType, Status } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { leaveStore } from '#lib/stores/leaves.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import {
		HOMEROOM_SUBJECT_CODE,
		STATUS,
		formatPeriodLabel,
		formatPeriodShortLabel,
		getFullName,
		getRoomLocation,
		isHomeroomPeriod
	} from '#lib/utils/attendance.js';
	import { TODAY, TODAY_KEY, addDaysToDateKey, formatThaiDate, fromDateKey } from '#lib/utils/date.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import StatusBar from '#lib/components/ui/StatusBar.svelte';
	import PhotoAttachField from './PhotoAttachField.svelte';
	import { ArrowLeft, Camera, CheckCheck, Save, CircleCheck, CircleAlert, Clock, MapPin, MessageSquarePlus, Users, Link2, LoaderCircle } from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const SELECTED_STATUS_CLASS: Record<Status, string> = {
		present: 'bg-present-100 text-present-ink ring-2 ring-present ring-inset font-semibold',
		late: 'bg-late-100 text-late-ink ring-2 ring-late ring-inset font-semibold',
		absent: 'bg-absent-100 text-absent-ink ring-2 ring-absent ring-inset font-semibold',
		leave: 'bg-leave-100 text-leave-ink ring-2 ring-leave ring-inset font-semibold'
	};
	const ROW_TINT_CLASS: Partial<Record<Status, string>> = { absent: 'bg-absent-50/70', late: 'bg-late-50/70', leave: 'bg-leave-50/70' };
	const LEAVE_TYPE_LABELS: Record<LeaveType, string> = { SICK: 'ลาป่วย', PERSONAL: 'ลากิจ', OTHER: 'ลาอื่นๆ' };
	const MAX_BACKDATE_DAYS = 14;
	const earliestBackdateKey = addDaysToDateKey(TODAY_KEY, -MAX_BACKDATE_DAYS);
	const currentPeriodNumber = academicStore.getCurrentPeriod();

	const classroomId = $derived(page.url.searchParams.get('room') ?? '');
	const classroom = $derived(classroomStore.getById(classroomId));
	const roster = $derived(classroom ? studentStore.getByClassroom(classroom.id) : []);

	let selectedDate = $state(TODAY_KEY);
	let backdateSessions = $state<AttendanceSession[]>([]);
	let isLoadingDateSessions = $state(false);
	let approvedLeavesByStudentId = $state<Record<string, LeaveRequest>>({});
	const approvedLeaveCount = $derived(Object.keys(approvedLeavesByStudentId).length);

	const isBackdate = $derived(selectedDate !== TODAY_KEY);
	const selectedDateObj = $derived(fromDateKey(selectedDate));
	const isWeekendDate = $derived([0, 6].includes(selectedDateObj.getDay()));
	const selectedHoliday = $derived(academicStore.getHoliday(selectedDate));
	const nonSchoolDayReason = $derived(
		isWeekendDate
			? 'วันที่เลือกเป็นวันเสาร์–อาทิตย์ ไม่ใช่วันเรียน'
			: selectedHoliday
				? `วันที่เลือกเป็นวันหยุดโรงเรียน (${selectedHoliday.name})`
				: ''
	);

	// Load sessions for a backdated day whenever room or selectedDate changes.
	$effect(() => {
		const targetRoomId = classroom?.id;
		const date = selectedDate;
		if (!targetRoomId || date === TODAY_KEY) {
			backdateSessions = [];
			isLoadingDateSessions = false;
			return;
		}
		let isCurrent = true;
		isLoadingDateSessions = true;
		attendanceStore
			.listForClassroomDate(targetRoomId, date)
			.then((sessions) => {
				if (isCurrent) {
					backdateSessions = sessions;
				}
			})
			.catch((error: Error) => {
				if (isCurrent) {
					toastStore.show(error.message, 'error');
					backdateSessions = [];
				}
			})
			.finally(() => {
				if (isCurrent) {
					isLoadingDateSessions = false;
				}
			});
		return () => {
			isCurrent = false;
		};
	});

	// Load approved online leave requests for this room + date to pre-fill "leave" on unsaved periods.
	$effect(() => {
		const targetRoomId = classroom?.id;
		const date = selectedDate;
		if (!targetRoomId || !date) {
			approvedLeavesByStudentId = {};
			return;
		}
		let isCurrent = true;
		leaveStore
			.listApprovedForClassroomDate(targetRoomId, date)
			.then((approved) => {
				if (!isCurrent) {
					return;
				}
				const nextMap: Record<string, LeaveRequest> = {};
				for (const item of approved) {
					nextMap[item.studentId] = item;
				}
				approvedLeavesByStudentId = nextMap;
			})
			.catch(() => {
				if (isCurrent) {
					approvedLeavesByStudentId = {};
				}
			});
		return () => {
			isCurrent = false;
		};
	});

	function getSessionForDate(roomId: string, periodNumber: number) {
		if (selectedDate === TODAY_KEY) {
			return attendanceStore.getSession(roomId, periodNumber);
		}
		return backdateSessions.find((session) => session.classroomId === roomId && session.period === periodNumber);
	}

	function upsertBackdateSession(saved: AttendanceSession) {
		if (selectedDate !== TODAY_KEY) {
			backdateSessions = [...backdateSessions.filter((session) => session.id !== saved.id), saved];
		}
	}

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
	const savedSession = $derived(classroom ? getSessionForDate(classroom.id, selectedPeriodNumber) : undefined);
	const nextSavedSession = $derived(classroom && nextPeriod ? getSessionForDate(classroom.id, nextPeriod.number) : undefined);

	let statusByStudentId = $state<Record<string, Status>>({});
	let subjectCode = $state('');
	let sessionNote = $state('');
	let hasUnsavedChanges = $state(false);
	let isDoublePeriod = $state(false);
	let photoFile = $state<File | null>(null);
	let removeSavedPhoto = $state(false);
	let isSaving = $state(false);
	let isNoteExpanded = $state(false);
	let isPhotoExpanded = $state(false);

	// Load the saved session (or default everyone to present, pre-filling approved leaves) whenever room/date/period changes.
	$effect(() => {
		const _date = selectedDate;
		void _date;
		const savedStatuses = savedSession?.records ?? {};
		const approvedLeaves = approvedLeavesByStudentId;
		const nextStatuses: Record<string, Status> = {};
		for (const student of roster) {
			if (savedSession) {
				nextStatuses[student.id] = savedStatuses[student.id] ?? 'present';
			} else if (approvedLeaves[student.id]) {
				nextStatuses[student.id] = 'leave';
			} else {
				nextStatuses[student.id] = 'present';
			}
		}
		statusByStudentId = nextStatuses;
		subjectCode = savedSession?.subjectCode ?? (isHomeroom ? HOMEROOM_SUBJECT_CODE : '');
		sessionNote = savedSession?.note ?? '';
		hasUnsavedChanges = false;
		isDoublePeriod = false;
		// Saving updates the session before the photo goes up; keep the photo until saveAttendance is done with it.
		if (!untrack(() => isSaving)) {
			photoFile = null;
			removeSavedPhoto = false;
			isNoteExpanded = false;
			isPhotoExpanded = false;
		}
	});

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
		goto(`/teacher/attendance?room=${classroomId}&period=${periodNumber}`, { replace: true });
	}
	function setStudentStatus(studentId: string, status: Status) {
		statusByStudentId[studentId] = status;
		hasUnsavedChanges = true;
	}
	function markAllPresent() {
		for (const student of roster) statusByStudentId[student.id] = 'present';
		hasUnsavedChanges = true;
	}
	async function saveAttendance() {
		if (!classroom) {
			return;
		}
		if (nonSchoolDayReason) {
			return toastStore.show(nonSchoolDayReason, 'error');
		}
		const effectiveSubjectCode = isHomeroom ? HOMEROOM_SUBJECT_CODE : subjectCode.trim();
		if (!effectiveSubjectCode) {
			return toastStore.show('กรุณากรอกรหัสวิชา', 'error');
		}
		const classroomToSave = classroom;
		const targetDate = selectedDate;
		const periodNumber = selectedPeriodNumber;
		const pairedNextPeriod = isDoublePeriod && !isHomeroom ? nextPeriod : undefined;
		const snapshotRecords = $state.snapshot(statusByStudentId);
		const noteToSave = sessionNote.trim() || null;
		const fileToUpload = photoFile;
		const shouldRemovePhoto = removeSavedPhoto && !fileToUpload;
		const periodLabel = pairedNextPeriod ? `คาบ ${periodNumber}–${pairedNextPeriod.number}` : formatPeriodLabel(periodNumber);

		isSaving = true;
		const isSaved = await toastStore.runAction(
			async () => {
				let primarySession = await attendanceStore.saveSession(classroomToSave.id, periodNumber, effectiveSubjectCode, snapshotRecords, {
					date: targetDate,
					note: noteToSave
				});
				upsertBackdateSession(primarySession);
				let nextSession = pairedNextPeriod
					? await attendanceStore.saveSession(classroomToSave.id, pairedNextPeriod.number, effectiveSubjectCode, snapshotRecords, {
							date: targetDate,
							note: noteToSave
						})
					: null;
				if (nextSession) {
					upsertBackdateSession(nextSession);
				}

				if (fileToUpload) {
					primarySession = await attendanceStore.uploadPhoto(primarySession.id, fileToUpload);
					upsertBackdateSession(primarySession);
					if (nextSession) {
						nextSession = await attendanceStore.uploadPhoto(nextSession.id, fileToUpload);
						upsertBackdateSession(nextSession);
					}
				} else if (shouldRemovePhoto) {
					primarySession = await attendanceStore.deletePhoto(primarySession.id);
					upsertBackdateSession(primarySession);
					if (nextSession) {
						nextSession = await attendanceStore.deletePhoto(nextSession.id);
						upsertBackdateSession(nextSession);
					}
				}
			},
			`บันทึกการเช็คชื่อ ${classroomToSave.name} ${periodLabel} แล้ว`,
			fileToUpload ? `กำลังบันทึกการเช็คชื่อและอัปโหลดรูป ${periodLabel}...` : `กำลังบันทึกการเช็คชื่อ ${periodLabel}...`
		);
		if (isSaved) {
			hasUnsavedChanges = false;
			isDoublePeriod = false;
			photoFile = null;
			removeSavedPhoto = false;
		} else if (photoFile || removeSavedPhoto) {
			// the marks may have saved while the photo did not; keep the save button on so it can be retried
			hasUnsavedChanges = true;
		}
		isSaving = false;
	}
</script>

<svelte:head>
	<title>{classroom ? `เช็คชื่อ ห้อง ${classroom.name}` : 'เช็คชื่อนักเรียน'} · ระบบ IT บริหารสถานศึกษา</title>
</svelte:head>

<a href="/teacher" class="back-link"><ArrowLeft size={16} />เลือกห้องอื่น</a>

{#if !classroom}
	<PageHeader title="เช็คชื่อนักเรียน" subtitle={formatThaiDate(TODAY)} />
	<div class="card p-10 text-center text-body text-ink-faint">ไม่พบห้องเรียน <a href="/teacher" class="text-brand-600 hover:underline">เลือกห้อง</a></div>
{:else}
	<!-- overflow-clip, not hidden: hidden makes the card a scroll box and the save bar could never stick to the screen -->
	<section class="card mx-auto max-w-4xl overflow-clip">
		<!-- Room + period + subject code -->
		<div class="border-b border-line px-5 pt-5 pb-4">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="text-display leading-tight font-semibold">ห้อง {classroom.name}</h1>
					<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-faint">
						<span>{formatThaiDate(selectedDateObj)}</span>
						{#if getRoomLocation(classroom.room)}<span class="flex items-center gap-1"><MapPin size={13} />{getRoomLocation(classroom.room)}</span>{/if}
						<span class="flex items-center gap-1"><Users size={13} />{roster.length} คน</span>
						{#if isLoadingDateSessions}
							<LoaderCircle size={13} class="animate-spin text-ink-faint" />
						{/if}
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<DatePicker bind:value={selectedDate} min={earliestBackdateKey} max={TODAY_KEY} label="วันที่เช็คชื่อ" />
					{#if isBackdate}
						<Button variant="outline" onclick={() => (selectedDate = TODAY_KEY)}>กลับวันนี้</Button>
					{/if}
					{#if savedSession && !hasUnsavedChanges}
						<Badge class="text-ink-soft"
							><CircleCheck size={13} class="shrink-0 text-present" />บันทึกแล้ว · โดย {savedSession.recordedBy ?? '—'}</Badge>
					{:else if hasUnsavedChanges}
						<Badge><CircleAlert size={13} class="shrink-0 text-late" />มีการแก้ไขที่ยังไม่บันทึก</Badge>
					{:else}
						<Badge class="text-ink-faint"><Clock size={13} class="shrink-0 text-ink-faint" />ยังไม่เช็คคาบนี้</Badge>
					{/if}
				</div>
			</div>

			{#if nonSchoolDayReason}
				<Alert class="mt-4">{nonSchoolDayReason} — ไม่ต้องเช็คชื่อในวันนี้</Alert>
			{:else if isBackdate}
				<div class="mt-3 rounded-lg border border-mark-300 bg-mark-50 px-3.5 py-2 text-small text-ink">
					กำลังเช็คชื่อ/แก้ไขย้อนหลังสำหรับ <b>{formatThaiDate(selectedDateObj)}</b> (ย้อนหลังได้ไม่เกิน {MAX_BACKDATE_DAYS} วัน · ระบบบันทึกประวัติการแก้ไขไว้ทั้งหมด)
				</div>
			{/if}

			{#if approvedLeaveCount > 0}
				<div class="mt-3 rounded-lg border border-leave/30 bg-leave-50/80 px-3.5 py-2 text-small text-leave-ink">
					มีนักเรียนได้รับอนุมัติใบลาออนไลน์แล้ว <b>{approvedLeaveCount} คน</b> ในวันที่นี้{savedSession
						? ' (คาบนี้บันทึกแล้ว — แสดงป้ายใบลากำกับไว้)'
						: ' — ระบบตั้งสถานะ "ลา" ให้อัตโนมัติแล้ว'}
				</div>
			{/if}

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
							{@const isChecked = !!getSessionForDate(classroom.id, period.number)}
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
								<span class="block text-body font-semibold">{formatPeriodShortLabel(period.number)}</span>
								<span class="mono block text-micro {isHighlighted ? 'text-brand-100' : 'text-ink-faint'}">{period.start}</span>
								{#if isChecked}<span
										class="absolute top-1 right-1 size-1.5 rounded-full {isHighlighted ? 'bg-white' : 'bg-present'}"
										aria-hidden="true"
									></span><span class="sr-only">เช็คแล้ว</span>{/if}
								{#if !isBackdate && period.number === currentPeriodNumber}<span
										class="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-mark-400"
										aria-hidden="true"
									></span><span class="sr-only">คาบปัจจุบัน</span>{/if}
							</button>
						{/each}
					</div>
					{#if nextPeriod}
						<div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
							<label
								class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-small transition-colors {isDoublePeriod
									? 'border-ink bg-mark-50 font-medium text-ink'
									: 'border-line-strong bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}"
							>
								<Checkbox bind:checked={isDoublePeriod} />
								<Link2 size={14} class="shrink-0" />
								<span>เช็คควบคาบถัดไปด้วย (คาบ {selectedPeriodNumber}–{nextPeriod.number})</span>
							</label>
							{#if isDoublePeriod && nextSavedSession}
								<Badge class="text-ink-soft">
									<CircleAlert size={13} class="shrink-0 text-late" />คาบ {nextPeriod.number} เช็คไว้แล้ว ({nextSavedSession.subjectCode}) · จะบันทึกทับ
								</Badge>
							{/if}
						</div>
					{/if}
				</div>
				{#if isHomeroom}
					<div class="rounded-lg border border-line bg-page/60 px-3.5 py-2.5 text-small text-ink-soft">
						เช็คชื่อช่วงเช้า (<strong class="font-semibold text-ink">โฮมรูม</strong>) — ไม่ต้องกรอกรหัสวิชา
					</div>
				{:else}
					<div>
						<Label  for="subject-code">รหัสวิชา</Label>
						<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
							<Input
								id="subject-code"
								class="mono h-11 w-40 uppercase"
								placeholder="เช่น ค31101"
								maxlength={20}
								autocomplete="off"
								bind:value={subjectCode}
								oninput={() => (hasUnsavedChanges = true)}
							/>
							{#if matchedSubject}
								<span class="text-lead font-medium text-ink">{matchedSubject.name}</span>
							{:else if subjectCode.trim() && gradeSubjects.length}
								<span class="text-small text-ink-faint">ไม่มีในรายวิชาของ ม.{classroom.grade} — บันทึกได้ตามที่พิมพ์</span>
							{/if}
						</div>
						{#if !matchedSubject && suggestedSubjects.length}
							<div class="mt-2 flex flex-wrap gap-1.5" aria-label="รายวิชาของ ม.{classroom.grade}">
								{#each suggestedSubjects as subject (subject.id)}
									<button
										type="button"
										class="min-h-10 rounded-md border border-line bg-white px-3 py-1.5 text-left text-small max-sm:min-h-11 text-ink-soft hover:border-brand-200 hover:bg-brand-50 hover:text-brand-900"
										onclick={() => selectSubject(subject.code)}><span class="mono font-medium text-ink">{subject.code}</span> {subject.name}</button
									>
								{/each}
							</div>
						{/if}
					</div>
				{/if}

				<!-- Compact optional extras bar so student #1 stays visible above the fold on desktop and mobile -->
				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						onclick={() => (isNoteExpanded = !isNoteExpanded)}
						class="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-small font-medium transition-colors {isNoteExpanded || sessionNote.trim()
							? 'border-ink bg-mark-50 text-ink'
							: 'border-line-strong bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}"
					>
						<MessageSquarePlus size={15} class="shrink-0" />
						{#if sessionNote.trim()}
							{isHomeroom ? 'บันทึกโฮมรูม (มีข้อความ)' : 'หมายเหตุคาบเรียน (มีข้อความ)'}
						{:else}
							{isHomeroom ? 'เพิ่มบันทึกโฮมรูม' : 'เพิ่มหมายเหตุคาบเรียน'}
						{/if}
					</button>

					<button
						type="button"
						onclick={() => (isPhotoExpanded = !isPhotoExpanded)}
						class="inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-small font-medium transition-colors {isPhotoExpanded || photoFile || (savedSession?.hasPhoto && !removeSavedPhoto)
							? 'border-ink bg-mark-50 text-ink'
							: 'border-line-strong bg-white text-ink-soft hover:border-ink/40 hover:text-ink'}"
					>
						<Camera size={15} class="shrink-0" />
						{#if photoFile}
							แนบรูปใหม่แล้ว
						{:else if savedSession?.hasPhoto && !removeSavedPhoto}
							มีรูปแนบแล้ว
						{:else}
							ถ่ายรูป / แนบรูปห้องเรียน
						{/if}
					</button>
				</div>

				{#if isNoteExpanded}
					<div>
						<Label for="session-note">{isHomeroom ? 'บันทึกโฮมรูมประจำวัน' : 'หมายเหตุคาบเรียน'} <span class="font-normal text-ink-faint">(ไม่บังคับ · เห็นเฉพาะครูและผู้ดูแล)</span></Label>
						<textarea
							id="session-note"
							rows="2"
							maxlength="500"
							placeholder={isHomeroom
								? 'เช่น แจ้งกิจกรรมหน้าเสาธง นักเรียนขอลาล่วงหน้า หรือเรื่องที่ต้องติดตาม'
								: 'เช่น งานที่มอบหมาย เหตุการณ์ในห้องเรียน หรือหมายเหตุเพิ่มเติม'}
							class="input min-h-[72px] w-full resize-y py-2"
							bind:value={sessionNote}
							oninput={() => (hasUnsavedChanges = true)}
						></textarea>
					</div>
				{/if}

				{#if isPhotoExpanded}
					<PhotoAttachField
						session={savedSession}
						bind:file={photoFile}
						bind:removeSaved={removeSavedPhoto}
						onchange={() => (hasUnsavedChanges = true)}
						modalTitle="รูปประกอบการเช็คชื่อ · ห้อง {classroom.name} {formatPeriodLabel(selectedPeriodNumber)}"
						modalSubtitle={formatThaiDate(selectedDateObj)}
					/>
				{/if}
			</div>

			<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
				<dl class="flex gap-5">
					{#each STATUS_ORDER as status}
						<div>
							<dt class="flex items-center gap-1.5 text-caption text-ink-faint">
								<span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}
							</dt>
							<dd class="figure text-display leading-tight {statusCounts[status] === 0 ? 'text-ink-faint' : ''}">{statusCounts[status]}</dd>
						</div>
					{/each}
				</dl>
				<Button variant="outline" onclick={markAllPresent}><CheckCheck size={15} />มาเรียนทุกคน</Button>
			</div>
			<div class="mt-3"><StatusBar counts={statusCounts} height="h-2" /></div>
		</div>

		<!-- Roster (mobile stacked rows: full-width Thai name above 4x44px status targets) -->
		<ul class="divide-y divide-line sm:hidden">
			{#each roster as student (student.id)}
				{@const studentStatus = statusByStudentId[student.id]}
				{@const approvedLeave = approvedLeavesByStudentId[student.id]}
				<li class="px-4 py-3.5 transition-colors {ROW_TINT_CLASS[studentStatus] ?? ''}">
					<div class="mb-2.5 flex flex-wrap items-baseline gap-2">
						<span class="mono w-6 shrink-0 text-ink-faint">{student.number}</span>
						<span class="min-w-0 flex-1 text-lead font-medium text-ink">{getFullName(student)}{#if student.nickname}<span class="font-normal text-ink-faint"> ({student.nickname})</span>{/if}</span>
						{#if approvedLeave}
							<Badge>ใบลาอนุมัติ · {LEAVE_TYPE_LABELS[approvedLeave.type]}</Badge>
						{/if}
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
								class="h-11 text-body font-medium transition-colors {index > 0 ? 'border-l border-line-strong' : ''} {studentStatus === status
									? SELECTED_STATUS_CLASS[status]
									: 'text-ink-faint hover:bg-page hover:text-ink'}">{STATUS[status].shortLabel}</button
							>
						{/each}
					</div>
				</li>
			{:else}
				<li class="px-5 py-10 text-center text-body text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</li>
			{/each}
		</ul>

		<!-- Roster (sm+ table) -->
		<div class="hidden overflow-x-auto sm:block">
			<Table.Root class="w-full">
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-1 pl-5 whitespace-nowrap">เลขที่</Table.Head><Table.Head class="hidden w-24 md:table-cell">รหัส</Table.Head><Table.Head>ชื่อ - สกุล</Table.Head><Table.Head
							class="pr-5 text-right">สถานะ</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each roster as student (student.id)}
						{@const studentStatus = statusByStudentId[student.id]}
						{@const approvedLeave = approvedLeavesByStudentId[student.id]}
						<Table.Row class={`border-b border-line transition-colors last:border-b-0 ${ROW_TINT_CLASS[studentStatus] ?? 'hover:bg-page/70'}`}>
							<Table.Cell class="mono pl-5 text-ink-faint">{student.number}</Table.Cell>
							<Table.Cell class="mono hidden text-ink-faint md:table-cell">{student.code}</Table.Cell>
							<Table.Cell class="px-4 font-medium text-ink">
								<div class="flex flex-wrap items-center gap-2">
									<span>{getFullName(student)}{#if student.nickname}<span class="font-normal text-ink-faint"> ({student.nickname})</span>{/if}</span>
									{#if approvedLeave}
										<Badge title={approvedLeave.reason}>ใบลาอนุมัติ · {LEAVE_TYPE_LABELS[approvedLeave.type]}</Badge>
									{/if}
								</div>
							</Table.Cell>
							<Table.Cell class="pr-5 pl-0">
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
											class="h-11 min-w-14 px-3 text-small font-medium transition-colors {index > 0
												? 'border-l border-line-strong'
												: ''} {studentStatus === status ? SELECTED_STATUS_CLASS[status] : 'text-ink-faint hover:bg-page hover:text-ink'}"
											>{STATUS[status].shortLabel}</button
										>
									{/each}
								</div>
							</Table.Cell>
						</Table.Row>
					{:else}
						<Table.Row><Table.Cell variant="plain" colspan={4} class="px-5 py-10 text-center text-body text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</Table.Cell></Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>

		<div class="sticky bottom-0 flex flex-col gap-2.5 border-t border-line bg-white/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
			<p class="text-small text-ink-faint sm:text-body">
				{#if isDoublePeriod && nextPeriod}
					คาบ {selectedPeriodNumber}–{nextPeriod.number} ({selectedPeriod.start}–{nextPeriod.end})
				{:else}
					{formatPeriodLabel(selectedPeriodNumber)} ({selectedPeriod.start}–{selectedPeriod.end})
				{/if}
				· มาเรียน
				<span class="figure text-lead sm:text-lead">{statusCounts.present + statusCounts.late}</span>/{roster.length} คน
			</p>
			<Button
				class="w-full sm:w-auto"
				onclick={saveAttendance}
				disabled={isSaving || isLoadingDateSessions || Boolean(nonSchoolDayReason) || !roster.length || (!!savedSession && !hasUnsavedChanges && !isDoublePeriod)}
			>
				<Save size={15} />{isDoublePeriod && nextPeriod ? `บันทึกการเช็คชื่อ (คาบ ${selectedPeriodNumber}–${nextPeriod.number})` : 'บันทึกการเช็คชื่อ'}
			</Button>
		</div>
	</section>
{/if}
