<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { formatPeriodLabel, formatPeriodShortLabel, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { formatThaiDate, TODAY } from '#lib/utils/date.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { MapPin, Users } from '@lucide/svelte';

	const currentPeriodNumber = academicStore.getCurrentPeriod();
	const sortedClassrooms = $derived([...classroomStore.classrooms].sort((first, second) => first.name.localeCompare(second.name, 'th')));
	const isHomeroom = (classroomId: string) => !!classroomStore.getById(classroomId)?.homeroomTeacherIds.includes(authStore.currentTeacherId);
	const currentPeriodText =
		currentPeriodNumber !== undefined
			? `ตอนนี้${formatPeriodLabel(currentPeriodNumber)} (${academicStore.getPeriod(currentPeriodNumber).start}–${academicStore.getPeriod(currentPeriodNumber).end})`
			: 'นอกเวลาเรียน';
</script>

<PageHeader title="เช็คชื่อ" subtitle="{formatThaiDate(TODAY)} · {currentPeriodText} · เลือกห้องที่จะเช็คชื่อ" />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	{#each sortedClassrooms as classroom (classroom.id)}
		{@const checkedPeriodCount = academicStore.periods.filter((period) => attendanceStore.getSession(classroom.id, period.number)).length}
		<a href="/teacher/attendance?room={classroom.id}" class="card group block p-5 transition-shadow hover:shadow-md">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h2 class="flex items-center gap-2 text-title font-semibold text-ink group-hover:text-brand-700">
						{classroom.name}
						{#if isHomeroom(classroom.id)}<Badge><Users size={13} class="shrink-0 text-mark-700" />ที่ปรึกษา</Badge>{/if}
					</h2>
					<p class="mt-1 flex flex-wrap items-center gap-x-3 text-small text-ink-faint">
						<span class="flex items-center gap-1"><MapPin size={13} />{classroom.room}</span>
						<span class="flex items-center gap-1"><Users size={13} />{studentStore.getByClassroom(classroom.id).length} คน</span>
					</p>
				</div>
				<span class="figure shrink-0 text-lead text-ink-faint">{checkedPeriodCount}/{academicStore.periods.length}</span>
			</div>
			<!-- today's periods: filled = checked, marigold ring = running now -->
			<ol
				class="mt-4 grid gap-1.5"
				style="grid-template-columns: repeat({Math.max(1, academicStore.periods.length)}, minmax(0, 1fr))"
				aria-label="คาบที่เช็คแล้ววันนี้"
			>
				{#each academicStore.periods as period}
					{@const session = attendanceStore.getSession(classroom.id, period.number)}
					<li
						class="flex h-9 items-center justify-center rounded-md text-caption font-medium {session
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
	{/each}
</div>
