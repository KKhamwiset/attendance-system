<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import type { Classroom } from '#lib/types.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { formatPeriodLabel, formatPeriodShortLabel, getRoomLocation, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { formatThaiDate, TODAY } from '#lib/utils/date.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { History, MapPin, Users } from '@lucide/svelte';

	// Rooms this teacher opened lately, on this device: a teacher teaches the same rooms week after week.
	const RECENT_ROOMS_STORAGE_KEY = 'teacher-recent-rooms';
	const GRADE_FILTER_STORAGE_KEY = 'teacher-room-grade';
	const RECENT_ROOM_LIMIT = 6;

	function readStorage(key: string) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}
	function writeStorage(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
		} catch {
			// private mode or storage full: the page still works, it just won't remember
		}
	}
	function readRecentRoomIds(): string[] {
		try {
			const saved = JSON.parse(readStorage(`${RECENT_ROOMS_STORAGE_KEY}:${authStore.currentTeacherId}`) ?? '[]');
			return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
		} catch {
			return [];
		}
	}
	const recentRoomIds = readRecentRoomIds();
	function rememberRoom(classroomId: string) {
		const nextIds = [classroomId, ...readRecentRoomIds().filter((id) => id !== classroomId)].slice(0, RECENT_ROOM_LIMIT);
		writeStorage(`${RECENT_ROOMS_STORAGE_KEY}:${authStore.currentTeacherId}`, JSON.stringify(nextIds));
	}

	const currentPeriodNumber = academicStore.getCurrentPeriod();
	const currentPeriodText =
		currentPeriodNumber !== undefined
			? `ตอนนี้${formatPeriodLabel(currentPeriodNumber)} (${academicStore.getPeriod(currentPeriodNumber).start}–${academicStore.getPeriod(currentPeriodNumber).end})`
			: 'นอกเวลาเรียน';

	const compareRooms = (first: Classroom, second: Classroom) => first.name.localeCompare(second.name, 'th', { numeric: true });
	const sortedClassrooms = $derived([...classroomStore.classrooms].sort(compareRooms));
	const isHomeroom = (classroom: Classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId);
	const myName = $derived(authStore.currentTeacher?.name ?? '');
	/** Rooms this teacher has already checked today. */
	const checkedByMeToday = $derived(
		new Set(attendanceStore.sessions.filter((session) => myName && session.recordedBy === myName).map((session) => session.classroomId))
	);
	type PinReason = 'homeroom' | 'checked' | 'recent';
	const getPinReason = (classroom: Classroom): PinReason | null => {
		if (isHomeroom(classroom)) {
			return 'homeroom';
		}
		if (checkedByMeToday.has(classroom.id)) {
			return 'checked';
		}
		if (recentRoomIds.includes(classroom.id)) {
			return 'recent';
		}
		return null;
	};
	const PIN_ORDER: Record<PinReason, number> = { homeroom: 0, checked: 1, recent: 2 };
	/** "ห้องของฉัน": homerooms first, then rooms checked today, then rooms opened lately (most recent first). */
	const myClassrooms = $derived(
		sortedClassrooms
			.filter((classroom) => getPinReason(classroom))
			.sort((first, second) => {
				const byReason = PIN_ORDER[getPinReason(first)!] - PIN_ORDER[getPinReason(second)!];
				if (byReason) {
					return byReason;
				}
				if (getPinReason(first) === 'recent') {
					return recentRoomIds.indexOf(first.id) - recentRoomIds.indexOf(second.id);
				}
				return compareRooms(first, second);
			})
	);
	const myClassroomIds = $derived(new Set(myClassrooms.map((classroom) => classroom.id)));
	const otherClassrooms = $derived(sortedClassrooms.filter((classroom) => !myClassroomIds.has(classroom.id)));

	const availableGrades = $derived([...new Set(otherClassrooms.map((classroom) => classroom.grade))].sort((first, second) => first - second));
	const savedGrade = readStorage(GRADE_FILTER_STORAGE_KEY);
	let gradeFilter = $state(savedGrade && /^(all|[1-6])$/.test(savedGrade) ? savedGrade : 'all');
	function setGradeFilter(nextFilter: string) {
		// a toggle group sends '' when the active chip is tapped again: keep a chip selected
		if (!nextFilter) {
			return;
		}
		gradeFilter = nextFilter;
		writeStorage(GRADE_FILTER_STORAGE_KEY, nextFilter);
	}
	const visibleOtherClassrooms = $derived(
		gradeFilter === 'all' ? otherClassrooms : otherClassrooms.filter((classroom) => String(classroom.grade) === gradeFilter)
	);
	const countInGrade = (grade: number) => otherClassrooms.filter((classroom) => classroom.grade === grade).length;
</script>

<PageHeader title="เช็คชื่อ" subtitle="{formatThaiDate(TODAY)} · {currentPeriodText} · เลือกห้องที่จะเช็คชื่อ" />

{#snippet roomCard(classroom: Classroom)}
	{@const checkedPeriodCount = academicStore.periods.filter((period) => attendanceStore.getSession(classroom.id, period.number)).length}
	{@const location = getRoomLocation(classroom.room)}
	{@const pinReason = getPinReason(classroom)}
	<a
		href="/teacher/attendance?room={classroom.id}"
		onclick={() => rememberRoom(classroom.id)}
		class="card group block p-4 transition-shadow hover:shadow-md sm:p-5"
	>
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 class="flex flex-wrap items-center gap-2 text-title font-semibold text-ink group-hover:text-brand-700">
					{classroom.name}
					{#if pinReason === 'homeroom'}
						<Badge><Users size={13} class="shrink-0 text-mark-700" />ที่ปรึกษา</Badge>
					{:else if pinReason === 'checked'}
						<Badge>เช็คแล้ววันนี้</Badge>
					{:else if pinReason === 'recent'}
						<Badge><History size={13} class="shrink-0 text-ink-faint" />เปิดล่าสุด</Badge>
					{/if}
				</h2>
				<p class="mt-1 flex flex-wrap items-center gap-x-3 text-small text-ink-faint">
					{#if location}<span class="flex items-center gap-1"><MapPin size={13} />{location}</span>{/if}
					<span class="flex items-center gap-1"><Users size={13} />{studentStore.getByClassroom(classroom.id).length} คน</span>
				</p>
			</div>
			<span class="figure shrink-0 text-lead text-ink-faint">{checkedPeriodCount}/{academicStore.periods.length}</span>
		</div>
		<!-- today's periods: filled = checked, marigold ring = running now -->
		<ol
			class="mt-3 grid gap-1.5 sm:mt-4"
			style="grid-template-columns: repeat({Math.max(1, academicStore.periods.length)}, minmax(0, 1fr))"
			aria-label="คาบที่เช็คแล้ววันนี้"
		>
			{#each academicStore.periods as period}
				{@const session = attendanceStore.getSession(classroom.id, period.number)}
				<li
					class="flex h-8 items-center justify-center rounded-md text-caption font-medium sm:h-9 {session
						? 'bg-present-100 text-present-ink ring-1 ring-present/50 ring-inset'
						: 'bg-page text-ink-faint'} {period.number === currentPeriodNumber ? 'ring-2 ring-mark-400 ring-offset-1' : ''}"
					title={session
						? isHomeroomPeriod(period.number)
							? `โฮมรูม · เช็คโดย ${session.recordedBy ?? '—'}`
							: `คาบ ${period.number} · ${session.subjectCode} · เช็คโดย ${session.recordedBy ?? '—'}`
						: `${formatPeriodLabel(period.number)} · ยังไม่เช็ค`}
				>
					{formatPeriodShortLabel(period.number)}
				</li>
			{/each}
		</ol>
	</a>
{/snippet}

{#if myClassrooms.length}
	<section class="mb-8" aria-labelledby="my-rooms-title">
		<h2 id="my-rooms-title" class="mb-3 text-lead font-semibold text-ink">ห้องของฉัน</h2>
		<div class="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
			{#each myClassrooms as classroom (classroom.id)}
				{@render roomCard(classroom)}
			{/each}
		</div>
	</section>
{/if}

<section aria-labelledby="other-rooms-title">
	<div class="mb-3 flex flex-wrap items-center justify-between gap-3">
		<h2 id="other-rooms-title" class="text-lead font-semibold text-ink">{myClassrooms.length ? 'ห้องอื่น ๆ' : 'ทุกห้อง'}</h2>
		{#if availableGrades.length > 1}
			<ToggleGroup.Root type="single" class="tab-strip" aria-label="กรองระดับชั้น" value={gradeFilter} onValueChange={setGradeFilter}>
				<ToggleGroup.Item value="all" class="px-2.5 lg:px-3">ทั้งหมด</ToggleGroup.Item>
				{#each availableGrades as grade (grade)}
					<ToggleGroup.Item value={String(grade)} class="px-2.5 lg:px-3">ม.{grade}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		{/if}
	</div>
	<div class="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
		{#each visibleOtherClassrooms as classroom (classroom.id)}
			{@render roomCard(classroom)}
		{:else}
			<p class="card col-span-full p-8 text-center text-body text-ink-faint">
				{otherClassrooms.length ? `ไม่มีห้องของ ม.${gradeFilter}` : 'ยังไม่มีห้องเรียนอื่น'}
			</p>
		{/each}
	</div>
</section>
