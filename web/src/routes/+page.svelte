<script lang="ts">
	import { app, DAYS, PERIODS, TODAY_DAY, periodOf, type ScheduleSlot, to } from '#lib/store.svelte.js';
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
		คณิตศาสตร์: 'bg-brand-500',
		ภาษาไทย: 'bg-mark-400',
		ภาษาอังกฤษ: 'bg-violet-500',
		ฟิสิกส์: 'bg-cyan-500',
		เคมี: 'bg-emerald-500',
		ชีววิทยา: 'bg-lime-600',
		สังคมศึกษา: 'bg-orange-500',
		วิทยาการคำนวณ: 'bg-fuchsia-500'
	};
</script>

<PageHeader title="ตารางเรียน" subtitle="ค้นหาเวลาเรียนตามวิชา ครูผู้สอน ห้องเรียน หรือสถานที่" />

<div class="mb-5">
	<div class="flex flex-col gap-3 md:flex-row">
		<div class="relative flex-1">
			<Search size={17} class="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400" />
			<input class="input h-11 pl-10 text-[14px] shadow-[0_1px_2px_rgba(20,38,64,0.04)]" aria-label="ค้นหาตารางเรียน" placeholder="ค้นหา เช่น คณิตศาสตร์, ม.5/1, ครูสมศรี, ห้องคอมพิวเตอร์" bind:value={q} />
			{#if q}
				<button class="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600" onclick={() => (q = '')} aria-label="ล้าง">
					<X size={16} />
				</button>
			{/if}
		</div>
		{#if q}
			<select class="input h-11 md:w-44" bind:value={dayFilter} aria-label="กรองตามวัน">
				<option value={0}>ทุกวัน</option>
				{#each [1, 2, 3, 4, 5] as d}<option value={d}>วัน{DAYS[d]}</option>{/each}
			</select>
		{:else}
			<select class="input h-11 md:w-56" bind:value={classId} aria-label="เลือกห้องเรียน">
				{#each app.classrooms as c}<option value={c.id}>ห้อง {c.name}</option>{/each}
			</select>
		{/if}
	</div>
</div>

{#if q}
	<div class="card overflow-hidden">
		<div class="border-b border-line px-4 py-3 text-[13px] text-slate-500">พบ {results.length} คาบเรียน</div>
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr><th class="th">วัน</th><th class="th">คาบ / เวลา</th><th class="th">วิชา</th><th class="th">ห้องเรียน</th><th class="th">ครูผู้สอน</th><th class="th">สถานที่</th><th class="th"></th></tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each results.slice(0, 80) as s (s.id)}
						{@const p = periodOf(s.period)}
						<tr class="hover:bg-slate-50/70 {isMine(s) ? 'bg-brand-50/40' : ''}">
							<td class="td">{DAYS[s.day]}{#if s.day === TODAY_DAY}<span class="chip ml-2 bg-brand-50 text-brand-700 ring-brand-200">วันนี้</span>{/if}</td>
							<td class="td tabular-nums">คาบ {s.period} <span class="text-slate-400">· {p.start}–{p.end}</span></td>
							<td class="td font-medium text-slate-900">{s.subject}</td>
							<td class="td">{app.classroom(s.classroomId)?.name}</td>
							<td class="td">ครู{app.teacher(s.teacherId)?.name}</td>
							<td class="td text-slate-500">{s.room}</td>
							<td class="td text-right">
								{#if isMine(s) && s.day === TODAY_DAY}
									<a href={to(`/teacher/attendance?slot=${s.id}`)} class="btn-primary px-2.5 py-1 text-[12px]"><ClipboardCheck size={14} />เช็คชื่อ</a>
								{/if}
							</td>
						</tr>
					{:else}
						<tr><td colspan="7" class="px-4 py-12 text-center text-[13px] text-slate-500">ไม่พบคาบเรียนที่ตรงกับ “{q}”</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
{:else if cls}
	<div class="card overflow-hidden">
		<div class="flex flex-wrap items-end justify-between gap-3 px-5 pt-4 pb-3">
			<div>
				<h2 class="text-[18px] font-semibold">ห้อง {cls.name}</h2>
				<p class="mt-1 flex flex-wrap items-center gap-x-1 text-[12px] text-slate-500">
					<MapPin size={13} />{cls.room} · ครูประจำชั้น {cls.homeroomTeacherIds.map((id) => app.teacher(id)?.name).join(', ') || '—'}
				</p>
			</div>
			{#if app.role === 'teacher'}
				<div class="flex items-center gap-4 text-[12px] text-slate-500">
					<span class="flex items-center gap-1.5"><span class="size-3 rounded-[3px] bg-brand-100 ring-1 ring-brand-200"></span>คาบที่ฉันสอน</span>
					<span class="flex items-center gap-1.5"><CircleCheck size={13} class="text-emerald-600" />เช็คชื่อแล้ว</span>
				</div>
			{/if}
		</div>
		<div class="overflow-x-auto">
			<table class="w-full min-w-[980px] table-fixed border-collapse">
				<thead>
					<tr>
						<th class="th w-24 border-t pl-5">วัน</th>
						{#each PERIODS as p}
							{#if p.no === 5}<th class="th w-9 border-t border-l px-0"></th>{/if}
							<th class="th border-t border-l border-line text-left">
								<span class="block font-medium text-slate-700">คาบ {p.no}</span>
								<span class="mono font-normal text-slate-400">{p.start}–{p.end}</span>
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each [1, 2, 3, 4, 5] as d}
						<tr class="border-b border-line last:border-b-0">
							<td class="py-3 pr-2 pl-5 align-top">
								<span class="flex items-center gap-1.5 text-[13px] font-medium {d === TODAY_DAY ? 'text-brand-900' : 'text-slate-600'}">
									{#if d === TODAY_DAY}<span class="size-1.5 rounded-full bg-mark-400"></span>{/if}{DAYS[d]}
								</span>
								{#if d === TODAY_DAY}<span class="mt-0.5 block pl-3 text-[11px] text-mark-700">วันนี้</span>{/if}
							</td>
							{#each PERIODS as p}
								{#if p.no === 5}<td class="border-l border-line bg-page text-center text-[11px] text-slate-400 [writing-mode:vertical-rl]">{d === 3 ? 'พักกลางวัน' : ''}</td>{/if}
								{@const s = grid.get(`${d}-${p.no}`)}
								<td class="border-l border-line align-top {s && isMine(s) ? 'bg-brand-50' : d === TODAY_DAY ? 'bg-mark-50/40' : ''}">
									{#if s}
										<div class="px-3 py-2.5">
											<p class="flex items-center gap-1.5 truncate text-[12px] font-medium text-slate-800">
												<span class="size-1.5 shrink-0 rounded-full {subjectTone[s.subject] ?? 'bg-slate-400'}"></span>{s.subject}
											</p>
											<p class="mt-0.5 truncate text-[11px] text-slate-500">ครู{app.teacher(s.teacherId)?.name ?? '—'}</p>
											<p class="truncate text-[11px] text-slate-400">{s.room}</p>
											{#if isMine(s) && d === TODAY_DAY}
												{#if checked(s)}
													<a href={to(`/teacher/attendance?slot=${s.id}`)} class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"><CircleCheck size={12} />เช็คแล้ว</a>
												{:else}
													<a href={to(`/teacher/attendance?slot=${s.id}`)} class="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-brand-600 hover:underline"><ClipboardCheck size={12} />เช็คชื่อ</a>
												{/if}
											{/if}
										</div>
									{:else}
										<div class="px-3 py-2.5 text-[11px] text-slate-300">ว่าง</div>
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
