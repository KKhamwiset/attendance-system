<script lang="ts">
	import { app, DAYS, PERIODS, TODAY_DAY, periodOf, type ScheduleSlot } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Search, ClipboardCheck, CircleCheck, MapPin, X } from '@lucide/svelte';

	let q = $state('');
	let classId = $state(
		app.role === 'teacher'
			? (app.classrooms.find((c) => c.homeroomTeacherIds.includes(app.currentTeacherId))?.id ?? app.classrooms[0]?.id)
			: app.classrooms[0]?.id
	);
	let dayFilter = $state(0); // 0 = all days for search

	const cls = $derived(app.classroom(classId));
	const grid = $derived.by(() => {
		const m = new Map<string, ScheduleSlot>();
		for (const s of app.slots) if (s.classroomId === classId) m.set(`${s.day}-${s.period}`, s);
		return m;
	});

	const results = $derived.by(() => {
		const term = q.trim().toLowerCase();
		if (!term) return [];
		return app.slots
			.filter((s) => {
				if (dayFilter && s.day !== dayFilter) return false;
				const t = app.teacher(s.teacherId);
				const c = app.classroom(s.classroomId);
				return [s.subject, t?.name, c?.name, s.room].some((x) => x?.toLowerCase().includes(term));
			})
			.sort((a, b) => a.day - b.day || a.period - b.period);
	});

	const isMine = (s: ScheduleSlot) => app.role === 'teacher' && s.teacherId === app.currentTeacherId;
	const checked = (s: ScheduleSlot) => !!app.record(s.id);

	const subjectTone: Record<string, string> = {
		คณิตศาสตร์: 'border-l-brand-500',
		ภาษาไทย: 'border-l-amber-500',
		ภาษาอังกฤษ: 'border-l-violet-500',
		ฟิสิกส์: 'border-l-cyan-500',
		เคมี: 'border-l-emerald-500',
		ชีววิทยา: 'border-l-lime-500',
		สังคมศึกษา: 'border-l-orange-500',
		วิทยาการคำนวณ: 'border-l-fuchsia-500'
	};
</script>

<PageHeader title="ตารางเรียน" subtitle="ค้นหาเวลาเรียนตามวิชา ครูผู้สอน ห้องเรียน หรือสถานที่" />

<div class="card mb-6 p-4">
	<div class="flex flex-col gap-3 md:flex-row">
		<div class="relative flex-1">
			<Search size={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
			<input class="input pl-10" placeholder="ค้นหา เช่น คณิตศาสตร์, ม.5/1, ครูสมศรี, ห้องคอมพิวเตอร์" bind:value={q} />
			{#if q}
				<button class="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600" onclick={() => (q = '')} aria-label="ล้าง">
					<X size={16} />
				</button>
			{/if}
		</div>
		{#if q}
			<select class="input md:w-44" bind:value={dayFilter}>
				<option value={0}>ทุกวัน</option>
				{#each [1, 2, 3, 4, 5] as d}<option value={d}>วัน{DAYS[d]}</option>{/each}
			</select>
		{:else}
			<select class="input md:w-56" bind:value={classId}>
				{#each app.classrooms as c}<option value={c.id}>ห้อง {c.name}</option>{/each}
			</select>
		{/if}
	</div>
</div>

{#if q}
	<div class="card overflow-hidden">
		<div class="border-b border-slate-100 px-4 py-3 text-sm text-slate-500">พบ {results.length} คาบเรียน</div>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead class="bg-slate-50">
					<tr><th class="th">วัน</th><th class="th">คาบ / เวลา</th><th class="th">วิชา</th><th class="th">ห้องเรียน</th><th class="th">ครูผู้สอน</th><th class="th">สถานที่</th><th class="th"></th></tr>
				</thead>
				<tbody class="divide-y divide-slate-100">
					{#each results.slice(0, 80) as s (s.id)}
						{@const p = periodOf(s.period)}
						<tr class="hover:bg-slate-50/60 {isMine(s) ? 'bg-brand-50/40' : ''}">
							<td class="td">{DAYS[s.day]}{#if s.day === TODAY_DAY}<span class="chip ml-2 bg-brand-50 text-brand-700 ring-brand-200">วันนี้</span>{/if}</td>
							<td class="td tabular-nums">คาบ {s.period} <span class="text-slate-400">· {p.start}–{p.end}</span></td>
							<td class="td font-medium text-slate-900">{s.subject}</td>
							<td class="td">{app.classroom(s.classroomId)?.name}</td>
							<td class="td">ครู{app.teacher(s.teacherId)?.name}</td>
							<td class="td text-slate-500">{s.room}</td>
							<td class="td text-right">
								{#if isMine(s) && s.day === TODAY_DAY}
									<a href="/teacher/attendance?slot={s.id}" class="btn-primary px-2.5 py-1 text-xs"><ClipboardCheck size={14} />เช็คชื่อ</a>
								{/if}
							</td>
						</tr>
					{:else}
						<tr><td colspan="7" class="px-4 py-12 text-center text-sm text-slate-500">ไม่พบคาบเรียนที่ตรงกับ “{q}”</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
{:else if cls}
	<div class="card overflow-hidden">
		<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
			<div>
				<h2 class="font-semibold text-slate-900">ตารางเรียนห้อง {cls.name}</h2>
				<p class="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
					<MapPin size={14} />{cls.room} · ครูประจำชั้น: {cls.homeroomTeacherIds.map((id) => app.teacher(id)?.name).join(', ') || '—'}
				</p>
			</div>
			{#if app.role === 'teacher'}
				<div class="flex items-center gap-4 text-xs text-slate-500">
					<span class="flex items-center gap-1.5"><span class="size-2.5 rounded-sm bg-brand-500"></span>คาบที่ฉันสอน</span>
					<span class="flex items-center gap-1.5"><CircleCheck size={14} class="text-emerald-600" />เช็คชื่อแล้ว</span>
				</div>
			{/if}
		</div>
		<div class="overflow-x-auto">
			<table class="w-full min-w-[960px] table-fixed border-collapse">
				<thead>
					<tr class="bg-slate-50">
						<th class="th w-24">วัน</th>
						{#each PERIODS as p}
							{#if p.no === 5}<th class="th w-10 px-0 text-center">พัก</th>{/if}
							<th class="th text-center">
								<span class="block text-slate-700 normal-case">คาบ {p.no}</span>
								<span class="font-normal tabular-nums normal-case">{p.start}–{p.end}</span>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each [1, 2, 3, 4, 5] as d}
						<tr class="border-t border-slate-100 {d === TODAY_DAY ? 'bg-brand-50/40' : ''}">
							<td class="td align-top font-medium text-slate-700">
								{DAYS[d]}
								{#if d === TODAY_DAY}<span class="mt-1 block text-xs font-normal text-brand-600">วันนี้</span>{/if}
							</td>
							{#each PERIODS as p}
								{#if p.no === 5}<td class="bg-slate-50 text-center text-[11px] text-slate-400 [writing-mode:vertical-rl]">{d === 3 ? 'พักกลางวัน' : ''}</td>{/if}
								{@const s = grid.get(`${d}-${p.no}`)}
								<td class="p-1.5 align-top">
									{#if s}
										<div
											class="h-full rounded-lg border border-l-4 border-slate-200 bg-white p-2 text-xs {subjectTone[s.subject] ?? 'border-l-slate-400'} {isMine(s)
												? 'ring-2 ring-brand-200'
												: ''}"
										>
											<p class="truncate font-semibold text-slate-800">{s.subject}</p>
											<p class="truncate text-slate-500">ครู{app.teacher(s.teacherId)?.name}</p>
											<p class="truncate text-slate-400">{s.room}</p>
											{#if isMine(s) && d === TODAY_DAY}
												{#if checked(s)}
													<a href="/teacher/attendance?slot={s.id}" class="mt-1.5 flex items-center gap-1 font-medium text-emerald-600"><CircleCheck size={13} />เช็คแล้ว</a>
												{:else}
													<a href="/teacher/attendance?slot={s.id}" class="mt-1.5 flex items-center gap-1 font-medium text-brand-600 hover:underline"><ClipboardCheck size={13} />เช็คชื่อ</a>
												{/if}
											{/if}
										</div>
									{:else}
										<div class="flex h-full min-h-16 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-300">ว่าง</div>
									{/if}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
{/if}
