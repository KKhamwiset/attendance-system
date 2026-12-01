<script lang="ts">
	import { app, rateOf, TODAY_KEY, TODAY_DAY, to } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatCard from '#lib/components/StatCard.svelte';
	import StatStrip from '#lib/components/StatStrip.svelte';
	import { Building2, GraduationCap, ArrowRight, TriangleAlert } from '@lucide/svelte';

	const todaySlots = $derived(app.slots.filter((s) => s.day === TODAY_DAY));
	const checkedToday = $derived(todaySlots.filter((s) => app.record(s.id, TODAY_KEY)).length);
	const noHomeroom = $derived(app.classrooms.filter((c) => c.homeroomTeacherIds.length === 0));

	const rows = $derived(
		app.classrooms.map((c) => ({
			c,
			students: app.studentsOf(c.id).length,
			rate: rateOf(app.classRecords(c.id))
		}))
	);
</script>

<PageHeader title="ภาพรวมระบบ" subtitle="สรุปข้อมูลห้องเรียน ครู และการเช็คชื่อของทั้งโรงเรียน">
	{#snippet actions()}
		<a href={to(`/admin/rooms`)} class="btn-ghost"><Building2 size={16} />จัดการห้องเรียน</a>
		<a href={to(`/admin/teachers`)} class="btn-primary"><GraduationCap size={16} />จัดการครู</a>
	{/snippet}
</PageHeader>

<StatStrip>
	<StatCard label="ห้องเรียนทั้งหมด" value={app.classrooms.length} hint={noHomeroom.length ? `${noHomeroom.length} ห้องยังไม่มีครูประจำชั้น` : 'มีครูประจำชั้นครบทุกห้อง'} tone={noHomeroom.length ? 'warn' : 'neutral'} />
	<StatCard label="ครูในระบบ" value={app.teachers.length} />
	<StatCard label="นักเรียนทั้งหมด" value={app.students.length} />
	<StatCard label="เช็คชื่อวันนี้" value="{checkedToday}/{todaySlots.length}" hint="คาบที่บันทึกแล้ว" tone={checkedToday === todaySlots.length ? 'good' : 'warn'} />
</StatStrip>

{#if noHomeroom.length}
	<div class="mb-6 flex items-center gap-3 rounded-xl border border-mark-400/40 bg-mark-50 px-4 py-3 text-[13px] text-mark-700" role="status">
		<TriangleAlert size={17} />
		ห้อง {noHomeroom.map((c) => c.name).join(', ')} ยังไม่มีครูประจำชั้น
		<a href={to(`/admin/rooms`)} class="ml-auto font-medium hover:underline">กำหนดครู</a>
	</div>
{/if}

<div class="card overflow-hidden">
	<div class="flex items-center justify-between border-b border-line px-5 py-4">
		<h2 class="text-[16px] font-semibold">สรุปรายห้อง</h2>
		<a href={to(`/admin/rooms`)} class="flex items-center gap-1 text-[13px] text-brand-600 hover:underline">ดูทั้งหมด<ArrowRight size={14} /></a>
	</div>
	<div class="overflow-x-auto">
		<table class="w-full">
			<thead>
				<tr><th class="th">ห้อง</th><th class="th">ครูประจำชั้น</th><th class="th">นักเรียน</th><th class="th">อัตราการมาเรียน (10 วัน)</th></tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each rows as { c, students, rate } (c.id)}
					<tr>
						<td class="td font-medium text-slate-900">{c.name}</td>
						<td class="td text-slate-600">{c.homeroomTeacherIds.map((id) => app.teacher(id)?.name).join(', ') || '—'}</td>
						<td class="td tabular-nums">{students}</td>
						<td class="td">
							<div class="flex items-center gap-3">
								<div class="h-2 w-40 rounded-full bg-slate-100">
									<div class="h-2 rounded-full {rate >= 90 ? 'bg-emerald-500' : rate >= 80 ? 'bg-mark-400' : 'bg-rose-500'}" style="width:{rate}%"></div>
								</div>
								<span class="text-[13px] tabular-nums text-slate-600">{rate ? `${rate}%` : '—'}</span>
							</div>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>
