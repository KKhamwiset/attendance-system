<script lang="ts">
	import { app, periodOf, rateOf, TODAY_DAY, TODAY_KEY, STATUS, fullName, type Status } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import { CalendarClock, Users, TrendingUp, ClipboardList, ArrowRight, CircleCheck, Clock } from '@lucide/svelte';

	const mySlots = $derived(
		app.slots.filter((s) => s.teacherId === app.currentTeacherId && s.day === TODAY_DAY).sort((a, b) => a.period - b.period)
	);
	const homerooms = $derived(app.classrooms.filter((c) => c.homeroomTeacherIds.includes(app.currentTeacherId)));
	const homeroomStudents = $derived(app.students.filter((s) => homerooms.some((c) => c.id === s.classroomId)));
	const pending = $derived(mySlots.filter((s) => !app.record(s.id)).length);

	// Attendance of my homeroom classes (all slots, history)
	const classRecords = (classId: string) => app.classRecords(classId);
	const classRates = $derived(homerooms.map((c) => ({ c, rate: rateOf(classRecords(c.id)) })));
	const overall = $derived(rateOf(homerooms.flatMap((c) => classRecords(c.id))));

	// Students with most absences in homerooms
	const watch = $derived.by(() => {
		const count = new Map<string, Record<Status, number>>();
		for (const c of homerooms)
			for (const rec of classRecords(c.id))
				for (const [sid, st] of Object.entries(rec)) {
					const m = count.get(sid) ?? { present: 0, late: 0, absent: 0, leave: 0 };
					m[st]++;
					count.set(sid, m);
				}
		return [...count.entries()]
			.map(([sid, m]) => ({ s: app.students.find((x) => x.id === sid)!, m }))
			.filter((x) => x.s)
			.sort((a, b) => b.m.absent * 2 + b.m.late - (a.m.absent * 2 + a.m.late))
			.slice(0, 5);
	});

	const nowHM = new Date().toTimeString().slice(0, 5);
</script>

<PageHeader title="สวัสดี ครู{app.me.name}" subtitle="ภาพรวมการสอนและการเข้าเรียนของห้องที่คุณรับผิดชอบ">
	{#snippet actions()}
		<a href="/teacher/attendance" class="btn-primary"><ClipboardList size={16} />เริ่มเช็คชื่อ</a>
	{/snippet}
</PageHeader>

<div class="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
	<StatCard label="คาบสอนวันนี้" value={mySlots.length} hint="ตามตารางสอน" icon={CalendarClock} />
	<StatCard label="รอเช็คชื่อ" value={pending} hint="คาบของวันนี้" icon={ClipboardList} tone={pending ? 'amber' : 'emerald'} />
	<StatCard label="นักเรียนในความดูแล" value={homeroomStudents.length} hint="{homerooms.length} ห้องประจำชั้น" icon={Users} />
	<StatCard label="อัตราการมาเรียน" value="{overall}%" hint="10 วันเรียนล่าสุด" icon={TrendingUp} tone="emerald" />
</div>

<div class="grid gap-6 xl:grid-cols-3">
	<div class="card xl:col-span-2">
		<div class="flex items-center justify-between border-b border-slate-100 px-5 py-4">
			<h2 class="font-semibold text-slate-900">ตารางสอนวันนี้</h2>
			<a href="/" class="text-sm text-brand-600 hover:underline">ดูตารางทั้งหมด</a>
		</div>
		<ul class="divide-y divide-slate-100">
			{#each mySlots as s (s.id)}
				{@const p = periodOf(s.period)}
				{@const rec = app.record(s.id)}
				{@const live = nowHM >= p.start && nowHM < p.end}
				<li class="flex flex-wrap items-center gap-4 px-5 py-3.5">
					<div class="w-24 shrink-0">
						<p class="text-sm font-medium text-slate-900 tabular-nums">{p.start}–{p.end}</p>
						<p class="text-xs text-slate-500">คาบ {s.period}</p>
					</div>
					<div class="min-w-0 flex-1">
						<p class="text-sm font-medium text-slate-900">
							{s.subject} · {app.classroom(s.classroomId)?.name}
							{#if live}<span class="chip ml-1 bg-brand-50 text-brand-700 ring-brand-200"><span class="size-1.5 animate-pulse rounded-full bg-brand-500"></span>กำลังสอน</span>{/if}
						</p>
						<p class="text-xs text-slate-500">{s.room}</p>
					</div>
					{#if rec}
						{@const vals = Object.values(rec)}
						<div class="flex items-center gap-1.5">
							{#each ['present', 'late', 'absent', 'leave'] as const as k}
								{@const n = vals.filter((v) => v === k).length}
								{#if n}<span class="chip {STATUS[k].tone}">{STATUS[k].short} {n}</span>{/if}
							{/each}
						</div>
						<a href="/teacher/attendance?slot={s.id}" class="btn-ghost px-3 py-1.5 text-xs"><CircleCheck size={14} class="text-emerald-600" />แก้ไข</a>
					{:else}
						<span class="chip bg-slate-50 text-slate-500 ring-slate-200"><Clock size={12} />ยังไม่เช็ค</span>
						<a href="/teacher/attendance?slot={s.id}" class="btn-primary px-3 py-1.5 text-xs">เช็คชื่อ<ArrowRight size={14} /></a>
					{/if}
				</li>
			{:else}
				<li class="px-5 py-10 text-center text-sm text-slate-500">วันนี้ไม่มีคาบสอน</li>
			{/each}
		</ul>
	</div>

	<div class="space-y-6">
		<div class="card">
			<div class="border-b border-slate-100 px-5 py-4"><h2 class="font-semibold text-slate-900">การมาเรียนรายห้อง</h2></div>
			<ul class="space-y-4 px-5 py-4">
				{#each classRates as { c, rate }}
					<li>
						<div class="mb-1.5 flex justify-between text-sm">
							<a href="/teacher/classes/{c.id}" class="font-medium text-slate-700 hover:text-brand-600">{c.name}</a>
							<span class="tabular-nums text-slate-500">{rate}%</span>
						</div>
						<div class="h-2 rounded-full bg-slate-100">
							<div class="h-2 rounded-full {rate >= 90 ? 'bg-emerald-500' : rate >= 80 ? 'bg-amber-500' : 'bg-rose-500'}" style="width:{rate}%"></div>
						</div>
					</li>
				{/each}
			</ul>
		</div>

		<div class="card">
			<div class="border-b border-slate-100 px-5 py-4">
				<h2 class="font-semibold text-slate-900">นักเรียนที่ควรติดตาม</h2>
				<p class="text-xs text-slate-500">ขาด/สายบ่อยในห้องประจำชั้น</p>
			</div>
			<ul class="divide-y divide-slate-100">
				{#each watch as { s, m }}
					<li class="flex items-center justify-between gap-3 px-5 py-3">
						<div class="min-w-0">
							<p class="truncate text-sm font-medium text-slate-800">{fullName(s)}</p>
							<p class="text-xs text-slate-500">{app.classroom(s.classroomId)?.name} · เลขที่ {s.number}</p>
						</div>
						<div class="flex shrink-0 gap-1">
							<span class="chip {STATUS.absent.tone}">ขาด {m.absent}</span>
							<span class="chip {STATUS.late.tone}">สาย {m.late}</span>
						</div>
					</li>
				{/each}
			</ul>
		</div>
	</div>
</div>
