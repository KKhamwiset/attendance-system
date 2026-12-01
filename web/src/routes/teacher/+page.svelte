<script lang="ts">
	import { app, periodOf, rateOf, TODAY_DAY, TODAY_KEY, fullName, type Status, to } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import StatStrip from '#lib/components/StatStrip.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import { ClipboardList, ArrowRight } from '@lucide/svelte';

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
	const countOf = (rec: Record<string, Status>) => {
		const c: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
		for (const v of Object.values(rec)) c[v]++;
		return c;
	};
</script>


<PageHeader title="สวัสดี ครู{app.me.name}" subtitle="ภาพรวมการสอนและการเข้าเรียนของห้องที่คุณรับผิดชอบ">
	{#snippet actions()}
		<a href={to(`/teacher/attendance`)} class="btn-primary"><ClipboardList size={15} />เริ่มเช็คชื่อ</a>
	{/snippet}
</PageHeader>

<StatStrip>
	<StatCard label="คาบสอนวันนี้" value={mySlots.length} hint="ตามตารางสอน" />
	<StatCard label="รอเช็คชื่อ" value={pending} hint={pending ? 'คาบของวันนี้ที่ยังไม่บันทึก' : 'บันทึกครบทุกคาบแล้ว'} tone={pending ? 'warn' : 'good'} />
	<StatCard label="นักเรียนในความดูแล" value={homeroomStudents.length} hint="{homerooms.length} ห้องประจำชั้น" />
	<StatCard label="อัตราการมาเรียน" value="{overall}%" hint="ห้องประจำชั้น · 10 วันเรียนล่าสุด" tone={overall >= 90 ? 'good' : 'warn'} />
</StatStrip>

<div class="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
	<section class="card min-w-0">
		<div class="flex items-center justify-between px-5 pt-4 pb-3">
			<h2 class="text-[16px] font-semibold">ตารางสอนวันนี้</h2>
			<a href={to(`/`)} class="text-[13px] text-brand-600 hover:underline">ดูตารางทั้งหมด</a>
		</div>
		<ol class="px-5 pb-3">
			{#each mySlots as s, i (s.id)}
				{@const p = periodOf(s.period)}
				{@const rec = app.record(s.id)}
				{@const live = nowHM >= p.start && nowHM < p.end}
				{@const counts = rec ? countOf(rec) : null}
				<li class="grid grid-cols-[64px_20px_minmax(0,1fr)] items-stretch gap-x-3">
					<div class="pt-3.5 text-right">
						<p class="mono font-medium text-slate-800">{p.start}</p>
						<p class="mono text-slate-400">{p.end}</p>
					</div>
					<!-- rail -->
					<div class="relative flex justify-center">
						<span
							class="absolute w-px bg-line-strong {mySlots.length === 1
								? 'hidden'
								: i === 0
									? 'top-[23px] bottom-0'
									: i === mySlots.length - 1
										? 'top-0 h-[23px]'
										: 'top-0 bottom-0'}"
						></span>
						<span
							class="relative mt-[18px] size-2.5 rounded-full ring-4 ring-white {live
								? 'bg-mark-400'
								: rec
									? 'bg-emerald-500'
									: 'border-2 border-slate-300 bg-white'}"
						></span>
					</div>
					<div class="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line py-3 {i === mySlots.length - 1 ? 'border-b-0' : ''}">
						<div class="min-w-0 flex-1">
							<p class="flex flex-wrap items-center gap-x-2 text-[14px] font-medium text-slate-900">
								{app.classroom(s.classroomId)?.name}
								<span class="font-normal text-slate-500">{s.subject}</span>
								{#if live}<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">กำลังสอน</span>{/if}
							</p>
							<p class="text-[12px] text-slate-500">คาบ {s.period} · {s.room}</p>
						</div>
						{#if counts}
							<div class="w-36">
								<StatusBar {counts} />
								<p class="mt-1 text-[11px] text-slate-500">
									มา {counts.present + counts.late}/{Object.keys(rec!).length}{#if counts.absent} · <span class="text-rose-600">ขาด {counts.absent}</span>{/if}
								</p>
							</div>
							<a href={to(`/teacher/attendance?slot=${s.id}`)} class="btn-ghost h-8 px-3 text-[12px]">แก้ไข</a>
						{:else}
							<a href={to(`/teacher/attendance?slot=${s.id}`)} class="btn-primary h-8 px-3 text-[12px]">เช็คชื่อ<ArrowRight size={14} /></a>
						{/if}
					</div>
				</li>
			{:else}
				<li class="py-10 text-center text-[13px] text-slate-500">วันนี้ไม่มีคาบสอน</li>
			{/each}
		</ol>
	</section>

	<div class="space-y-6">
		<section class="card">
			<h2 class="px-5 pt-4 pb-1 text-[16px] font-semibold">การมาเรียนรายห้อง</h2>
			<p class="px-5 text-[12px] text-slate-500">ห้องที่คุณเป็นครูประจำชั้น · 10 วันเรียนล่าสุด</p>
			<ul class="space-y-3.5 px-5 pt-4 pb-5">
				{#each classRates as { c, rate }}
					<li>
						<div class="mb-1.5 flex items-baseline justify-between">
							<a href={to(`/teacher/classes/${c.id}`)} class="text-[13px] font-medium text-slate-800 hover:text-brand-600">{c.name}</a>
							<span class="figure text-[15px]">{rate}%</span>
						</div>
						<div class="h-1.5 rounded-full bg-slate-100">
							<div class="h-1.5 rounded-full {rate >= 90 ? 'bg-emerald-500' : rate >= 80 ? 'bg-mark-400' : 'bg-rose-500'}" style="width:{rate}%"></div>
						</div>
					</li>
				{/each}
			</ul>
		</section>

		<section class="card">
			<h2 class="px-5 pt-4 pb-1 text-[16px] font-semibold">นักเรียนที่ควรติดตาม</h2>
			<p class="px-5 pb-2 text-[12px] text-slate-500">ขาดหรือสายบ่อยที่สุดในห้องประจำชั้น</p>
			<table class="w-full">
				<thead>
					<tr><th class="th py-2 pl-5">นักเรียน</th><th class="th w-12 py-2 text-right">ขาด</th><th class="th w-14 py-2 pr-5 text-right">สาย</th></tr>
				</thead>
				<tbody>
					{#each watch as { s, m }}
						<tr class="border-b border-line last:border-b-0">
							<td class="py-2.5 pr-2 pl-5">
								<p class="truncate text-[13px] font-medium text-slate-800">{fullName(s)}</p>
								<p class="text-[11px] text-slate-500">{app.classroom(s.classroomId)?.name} · เลขที่ {s.number}</p>
							</td>
							<td class="figure py-2.5 text-right text-[15px] {m.absent ? 'text-rose-600' : 'text-slate-400'}">{m.absent}</td>
							<td class="figure py-2.5 pr-5 text-right text-[15px] {m.late ? 'text-mark-700' : 'text-slate-400'}">{m.late}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</section>
	</div>
</div>
