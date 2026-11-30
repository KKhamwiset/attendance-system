<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { app, periodOf, STATUS, TODAY, TODAY_DAY, thaiDate, fullName, type Status } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { Search, CheckCheck, Save, CircleCheck, MapPin, Users } from '@lucide/svelte';

	const mySlots = $derived(
		app.slots.filter((s) => s.teacherId === app.currentTeacherId && s.day === TODAY_DAY).sort((a, b) => a.period - b.period)
	);
	// Default (no ?slot) = first unchecked slot at page open; picked once so saving doesn't jump away.
	const initialSlot = (() => {
		const mine = app.slots.filter((s) => s.teacherId === app.currentTeacherId && s.day === TODAY_DAY).sort((a, b) => a.period - b.period);
		return (mine.find((s) => !app.record(s.id)) ?? mine[0])?.id;
	})();
	const slotId = $derived(page.url.searchParams.get('slot') ?? initialSlot);
	const slot = $derived(app.slots.find((s) => s.id === slotId));
	const cls = $derived(slot && app.classroom(slot.classroomId));
	const roster = $derived(slot ? app.studentsOf(slot.classroomId) : []);
	const saved = $derived(slot ? app.record(slot.id) : undefined);

	let marks = $state<Record<string, Status>>({});
	let dirty = $state(false);
	let q = $state('');

	// Load saved record (or default everyone to present) whenever the slot changes.
	$effect(() => {
		const base = saved ?? {};
		const next: Record<string, Status> = {};
		for (const s of roster) next[s.id] = base[s.id] ?? 'present';
		marks = next;
		dirty = false;
	});

	const filtered = $derived(
		roster.filter((s) => !q || fullName(s).includes(q) || s.code.includes(q) || String(s.number) === q)
	);
	const counts = $derived.by(() => {
		const c: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
		for (const v of Object.values(marks)) c[v]++;
		return c;
	});

	function set(id: string, st: Status) {
		marks[id] = st;
		dirty = true;
	}
	function allPresent() {
		for (const s of roster) marks[s.id] = 'present';
		dirty = true;
	}
	let saving = $state(false);
	async function save() {
		if (!slot) return;
		const s = slot;
		saving = true;
		if (await app.act(() => app.saveRecord(s.id, $state.snapshot(marks)), `บันทึกการเช็คชื่อ ${cls?.name} คาบ ${s.period} แล้ว`)) dirty = false;
		saving = false;
	}

	const order: Status[] = ['present', 'late', 'absent', 'leave'];
	const active: Record<Status, string> = {
		present: 'bg-emerald-600 text-white border-emerald-600',
		late: 'bg-amber-500 text-white border-amber-500',
		absent: 'bg-rose-600 text-white border-rose-600',
		leave: 'bg-sky-600 text-white border-sky-600'
	};
</script>

<PageHeader title="เช็คชื่อนักเรียน" subtitle={thaiDate(TODAY)} />

<div class="grid gap-6 lg:grid-cols-[280px_1fr]">
	<!-- Slot picker -->
	<div class="card h-fit">
		<div class="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">คาบสอนวันนี้</div>
		<ul class="p-2">
			{#each mySlots as s (s.id)}
				{@const p = periodOf(s.period)}
				<li>
					<button
						onclick={() => goto(`?slot=${s.id}`, { replaceState: true })}
						class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors {s.id === slotId
							? 'bg-brand-50 ring-1 ring-brand-200'
							: 'hover:bg-slate-50'}"
					>
						<div class="w-14 shrink-0 text-xs tabular-nums text-slate-500">{p.start}<br />{p.end}</div>
						<div class="min-w-0 flex-1">
							<p class="truncate text-sm font-medium text-slate-900">{app.classroom(s.classroomId)?.name}</p>
							<p class="truncate text-xs text-slate-500">คาบ {s.period} · {s.subject}</p>
						</div>
						{#if app.record(s.id)}<CircleCheck size={16} class="shrink-0 text-emerald-600" />{:else}<span class="size-2 shrink-0 rounded-full bg-amber-400"></span>{/if}
					</button>
				</li>
			{:else}
				<li class="px-3 py-6 text-center text-sm text-slate-500">วันนี้ไม่มีคาบสอน</li>
			{/each}
		</ul>
	</div>

	{#if slot && cls}
		<div class="min-w-0 space-y-4">
			<!-- Slot header -->
			<div class="card flex flex-wrap items-center justify-between gap-4 p-5">
				<div>
					<div class="flex items-center gap-2">
						<h2 class="text-lg font-semibold text-slate-900">{cls.name} · {slot.subject}</h2>
						{#if saved && !dirty}
							<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200"><CircleCheck size={12} />บันทึกแล้ว</span>
						{:else}
							<span class="chip bg-amber-50 text-amber-700 ring-amber-200">ยังไม่บันทึก</span>
						{/if}
					</div>
					<p class="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
						<span>คาบ {slot.period} · {periodOf(slot.period).start}–{periodOf(slot.period).end}</span>
						<span class="flex items-center gap-1"><MapPin size={14} />{slot.room}</span>
						<span class="flex items-center gap-1"><Users size={14} />{roster.length} คน</span>
					</p>
				</div>
				<div class="grid grid-cols-4 gap-2">
					{#each order as k}
						<div class="rounded-lg px-3 py-2 text-center ring-1 ring-inset {STATUS[k].tone}">
							<p class="text-lg leading-none font-semibold tabular-nums">{counts[k]}</p>
							<p class="mt-1 text-xs">{STATUS[k].label}</p>
						</div>
					{/each}
				</div>
			</div>

			<!-- Roster -->
			<div class="card overflow-hidden">
				<div class="flex flex-wrap items-center gap-3 border-b border-slate-100 p-3">
					<div class="relative min-w-48 flex-1">
						<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
						<input class="input py-1.5 pl-9" placeholder="ค้นหาชื่อ / รหัส / เลขที่" bind:value={q} />
					</div>
					<button class="btn-ghost py-1.5" onclick={allPresent}><CheckCheck size={16} />มาเรียนทุกคน</button>
				</div>
				<div class="overflow-x-auto">
					<table class="w-full">
						<thead class="bg-slate-50">
							<tr><th class="th w-16">เลขที่</th><th class="th w-28">รหัส</th><th class="th">ชื่อ - สกุล</th><th class="th text-right">สถานะ</th></tr>
						</thead>
						<tbody class="divide-y divide-slate-100">
							{#each filtered as s (s.id)}
								<tr class="hover:bg-slate-50/60">
									<td class="td tabular-nums text-slate-500">{s.number}</td>
									<td class="td tabular-nums text-slate-500">{s.code}</td>
									<td class="td font-medium text-slate-800">{fullName(s)}</td>
									<td class="td">
										<div class="flex justify-end gap-1">
											{#each order as k}
												<button
													onclick={() => set(s.id, k)}
													class="min-w-12 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors {marks[s.id] === k
														? active[k]
														: 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}">{STATUS[k].short}</button
												>
											{/each}
										</div>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<div class="sticky bottom-0 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
					<p class="text-sm text-slate-500">
						มาเรียน <span class="font-semibold text-slate-900">{counts.present + counts.late}</span> / {roster.length} คน
					</p>
					<button class="btn-primary" onclick={save} disabled={saving || (!!saved && !dirty)}><Save size={16} />บันทึกการเช็คชื่อ</button>
				</div>
			</div>
		</div>
	{:else}
		<div class="card p-10 text-center text-sm text-slate-500">เลือกคาบสอนเพื่อเริ่มเช็คชื่อ</div>
	{/if}
</div>
