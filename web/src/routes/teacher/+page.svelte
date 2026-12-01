<script lang="ts">
	import { app, PERIODS, periodOf, currentPeriod, thaiDate, TODAY } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { MapPin, Users } from '@lucide/svelte';

	const now = currentPeriod();
	const rooms = $derived([...app.classrooms].sort((a, b) => a.name.localeCompare(b.name, 'th')));
	const isHomeroom = (id: string) => !!app.classroom(id)?.homeroomTeacherIds.includes(app.currentTeacherId);
</script>

<PageHeader
	title="เช็คชื่อ"
	subtitle="{thaiDate(TODAY)} · {now ? `ตอนนี้คาบ ${now} (${periodOf(now).start}–${periodOf(now).end})` : 'นอกเวลาเรียน'} · เลือกห้องที่จะเช็คชื่อ"
/>

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	{#each rooms as c (c.id)}
		{@const done = PERIODS.filter((p) => app.session(c.id, p.no)).length}
		<a href="/teacher/attendance?room={c.id}" class="card group block p-5 transition-shadow hover:shadow-md">
			<div class="flex items-start justify-between gap-3">
				<div class="min-w-0">
					<h2 class="flex items-center gap-2 text-[18px] font-semibold text-slate-900 group-hover:text-brand-700">
						{c.name}
						{#if isHomeroom(c.id)}<span class="chip bg-brand-50 text-brand-700 ring-brand-200">ประจำชั้น</span>{/if}
					</h2>
					<p class="mt-1 flex flex-wrap items-center gap-x-3 text-[12px] text-slate-500">
						<span class="flex items-center gap-1"><MapPin size={13} />{c.room}</span>
						<span class="flex items-center gap-1"><Users size={13} />{app.studentsOf(c.id).length} คน</span>
					</p>
				</div>
				<span class="figure shrink-0 text-[15px] text-slate-500">{done}/{PERIODS.length}</span>
			</div>
			<!-- today's periods: filled = checked, marigold ring = running now -->
			<ol class="mt-4 grid grid-cols-7 gap-1.5" aria-label="คาบที่เช็คแล้ววันนี้">
				{#each PERIODS as p}
					{@const s = app.session(c.id, p.no)}
					<li
						class="flex h-7 items-center justify-center rounded-md text-[11px] font-medium {s
							? 'bg-emerald-600 text-white'
							: 'bg-slate-100 text-slate-400'} {p.no === now ? 'ring-2 ring-mark-400 ring-offset-1' : ''}"
						title={s ? `คาบ ${p.no} · ${s.subjectCode} · เช็คโดย ${s.recordedBy ?? '—'}` : `คาบ ${p.no} · ยังไม่เช็ค`}
					>
						{p.no}
					</li>
				{/each}
			</ol>
		</a>
	{/each}
</div>
