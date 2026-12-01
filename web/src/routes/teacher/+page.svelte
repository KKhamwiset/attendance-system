<script lang="ts">
	import { app, PERIODS, getPeriod, getCurrentPeriod, formatThaiDate, TODAY } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { MapPin, Users } from '@lucide/svelte';

	const currentPeriodNumber = getCurrentPeriod();
	const sortedClassrooms = $derived([...app.classrooms].sort((first, second) => first.name.localeCompare(second.name, 'th')));
	const isHomeroom = (classroomId: string) => !!app.getClassroom(classroomId)?.homeroomTeacherIds.includes(app.currentTeacherId);
	const currentPeriodText = currentPeriodNumber
		? `ตอนนี้คาบ ${currentPeriodNumber} (${getPeriod(currentPeriodNumber).start}–${getPeriod(currentPeriodNumber).end})`
		: 'นอกเวลาเรียน';
</script>

<PageHeader title="เช็คชื่อ" subtitle="{formatThaiDate(TODAY)} · {currentPeriodText} · เลือกห้องที่จะเช็คชื่อ" />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	{#each sortedClassrooms as classroom (classroom.id)}
		{@const checkedPeriodCount = PERIODS.filter((period) => app.getSession(classroom.id, period.number)).length}
		<a href="/teacher/attendance?room={classroom.id}" class="card group block p-5 transition-shadow hover:shadow-md">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h2 class="flex items-center gap-2 text-[18px] font-semibold text-slate-900 group-hover:text-brand-700">
						{classroom.name}
						{#if isHomeroom(classroom.id)}<span class="chip bg-brand-50 text-brand-700 ring-brand-200">ประจำชั้น</span>{/if}
					</h2>
					<p class="mt-1 flex flex-wrap items-center gap-x-3 text-[12px] text-slate-500">
						<span class="flex items-center gap-1"><MapPin size={13} />{classroom.room}</span>
						<span class="flex items-center gap-1"><Users size={13} />{app.getStudentsInClassroom(classroom.id).length} คน</span>
					</p>
				</div>
				<span class="figure shrink-0 text-[15px] text-slate-500">{checkedPeriodCount}/{PERIODS.length}</span>
			</div>
			<!-- today's periods: filled = checked, marigold ring = running now -->
			<ol class="mt-4 grid grid-cols-7 gap-1.5" aria-label="คาบที่เช็คแล้ววันนี้">
				{#each PERIODS as period}
					{@const session = app.getSession(classroom.id, period.number)}
					<li
						class="flex h-7 items-center justify-center rounded-md text-[11px] font-medium {session
							? 'bg-emerald-600 text-white'
							: 'bg-slate-100 text-slate-400'} {period.number === currentPeriodNumber ? 'ring-2 ring-mark-400 ring-offset-1' : ''}"
						title={session
							? `คาบ ${period.number} · ${session.subjectCode} · เช็คโดย ${session.recordedBy ?? '—'}`
							: `คาบ ${period.number} · ยังไม่เช็ค`}
					>
						{period.number}
					</li>
				{/each}
			</ol>
		</a>
	{/each}
</div>
