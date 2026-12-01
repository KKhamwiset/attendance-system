<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { app, periodOf, STATUS, TODAY, TODAY_DAY, thaiDate, fullName, type Status, to, routeParams } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import { Search, CheckCheck, Save, CircleCheck, MapPin, Users } from '@lucide/svelte';

	const mySlots = $derived(
		app.slots.filter((s) => s.teacherId === app.currentTeacherId && s.day === TODAY_DAY).sort((a, b) => a.period - b.period)
	);
	// Default (no ?slot) = first unchecked slot at page open; picked once so saving doesn't jump away.
	const initialSlot = (() => {
		const mine = app.slots.filter((s) => s.teacherId === app.currentTeacherId && s.day === TODAY_DAY).sort((a, b) => a.period - b.period);
		return (mine.find((s) => !app.record(s.id)) ?? mine[0])?.id;
	})();
	const slotId = $derived(routeParams(page.url).get('slot') ?? initialSlot);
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
		present: 'bg-emerald-600 text-white',
		late: 'bg-mark-400 text-white',
		absent: 'bg-rose-600 text-white',
		leave: 'bg-sky-600 text-white'
	};
	// Keyboard entry: 1–4 sets the row's status, then focuses the same status in the next row.
	function onRowKey(e: KeyboardEvent, id: string) {
		const n = Number(e.key);
		if (!(n >= 1 && n <= 4)) return;
		e.preventDefault();
		set(id, order[n - 1]);
		const idx = filtered.findIndex((s) => s.id === id);
		const next = filtered[idx + 1];
		if (next) document.querySelector<HTMLButtonElement>(`[data-row="${next.id}"] button:nth-child(${n})`)?.focus();
	}</script>

<PageHeader title="เช็คชื่อนักเรียน" subtitle={thaiDate(TODAY)} />

<div class="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
	<!-- Slot picker -->
	<nav class="card h-fit lg:sticky lg:top-20" aria-label="คาบสอนวันนี้">
		<p class="px-4 pt-3.5 pb-2 text-[12px] font-medium text-slate-500">คาบสอนวันนี้</p>
		<ul class="px-2 pb-2">
			{#each mySlots as s (s.id)}
				{@const p = periodOf(s.period)}
				{@const done = !!app.record(s.id)}
				<li>
					<button
						onclick={() => goto(to(`/teacher/attendance?slot=${s.id}`), { replaceState: true })}
						aria-current={s.id === slotId ? 'true' : undefined}
						class="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors {s.id === slotId
							? 'bg-brand-50'
							: 'hover:bg-slate-50'}"
					>
						<span class="mono w-11 shrink-0 text-slate-500">{p.start}</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate text-[13px] font-medium {s.id === slotId ? 'text-brand-900' : 'text-slate-800'}">{app.classroom(s.classroomId)?.name}</span>
							<span class="block truncate text-[11px] text-slate-500">คาบ {s.period} · {s.subject}</span>
						</span>
						{#if done}
							<CircleCheck size={15} class="shrink-0 text-emerald-600" aria-label="เช็คแล้ว" />
						{:else}
							<span class="size-2 shrink-0 rounded-full border-2 border-slate-300" aria-label="ยังไม่เช็ค"></span>
						{/if}
					</button>
				</li>
			{:else}
				<li class="px-3 py-6 text-center text-[13px] text-slate-500">วันนี้ไม่มีคาบสอน</li>
			{/each}
		</ul>
	</nav>

	{#if slot && cls}
		<section class="card min-w-0 overflow-hidden">
			<!-- Slot header -->
			<div class="border-b border-line px-5 pt-5 pb-4">
				<div class="flex flex-wrap items-start justify-between gap-4">
					<div class="min-w-0">
						<div class="flex flex-wrap items-center gap-2">
							<h2 class="text-[20px] leading-tight font-semibold">{cls.name}</h2>
							<span class="text-[15px] text-slate-500">{slot.subject}</span>
							{#if saved && !dirty}
								<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200"><CircleCheck size={12} />บันทึกแล้ว</span>
							{:else if dirty}
								<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">มีการแก้ไขที่ยังไม่บันทึก</span>
							{:else}
								<span class="chip bg-slate-50 text-slate-600 ring-line-strong">ยังไม่บันทึก</span>
							{/if}
						</div>
						<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
							<span class="mono text-slate-600">คาบ {slot.period} · {periodOf(slot.period).start}–{periodOf(slot.period).end}</span>
							<span class="flex items-center gap-1"><MapPin size={13} />{slot.room}</span>
							<span class="flex items-center gap-1"><Users size={13} />{roster.length} คน</span>
						</p>
					</div>
					<dl class="flex gap-5">
						{#each order as k}
							<div>
								<dt class="flex items-center gap-1.5 text-[11px] text-slate-500"><span class="size-1.5 rounded-full {STATUS[k].dot}"></span>{STATUS[k].label}</dt>
								<dd class="figure text-[22px] leading-tight {counts[k] === 0 ? 'text-slate-300' : ''}">{counts[k]}</dd>
							</div>
						{/each}
					</dl>
				</div>
				<div class="mt-4"><StatusBar {counts} height="h-2" /></div>
			</div>

			<!-- Toolbar -->
			<div class="flex flex-wrap items-center gap-3 border-b border-line bg-page/60 px-4 py-2.5">
				<div class="relative min-w-48 flex-1">
					<Search size={15} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
					<input class="input pl-9" placeholder="ค้นหาชื่อ รหัส หรือเลขที่" bind:value={q} aria-label="ค้นหานักเรียน" />
				</div>
				<p class="hidden text-[12px] text-slate-500 xl:block">
					กด <kbd class="mono rounded border border-line-strong bg-white px-1">1</kbd>–<kbd class="mono rounded border border-line-strong bg-white px-1">4</kbd> เพื่อเลือกสถานะแล้วไปคนถัดไป
				</p>
				<button class="btn-ghost" onclick={allPresent}><CheckCheck size={15} />มาเรียนทุกคน</button>
			</div>

			<!-- Roster -->
			<div class="overflow-x-auto">
				<table class="w-full">
					<thead>
						<tr><th class="th w-12 pl-4 sm:w-16 sm:pl-5">เลขที่</th><th class="th hidden w-24 sm:table-cell">รหัส</th><th class="th">ชื่อ - สกุล</th><th class="th pr-4 text-right sm:pr-5">สถานะ</th></tr>
					</thead>
					<tbody>
						{#each filtered as s (s.id)}
							{@const m = marks[s.id]}
							<tr
								class="border-b border-line transition-colors last:border-b-0 {m === 'absent'
									? 'bg-rose-50/50'
									: m === 'late'
										? 'bg-mark-50/60'
										: m === 'leave'
											? 'bg-sky-50/50'
											: 'hover:bg-slate-50/70'}"
								onkeydown={(e) => onRowKey(e, s.id)}
							>
								<td class="td mono pl-4 text-slate-500 sm:pl-5">{s.number}</td>
								<td class="td mono hidden text-slate-500 sm:table-cell">{s.code}</td>
								<td class="td px-2 font-medium text-slate-800 sm:px-4">{fullName(s)}</td>
								<td class="td pr-4 pl-0 sm:pr-5">
									<div class="ml-auto flex w-fit overflow-hidden rounded-lg border border-line-strong bg-white" role="radiogroup" aria-label="สถานะของ {fullName(s)}" data-row={s.id}>
										{#each order as k, i}
											<button
												role="radio"
												aria-checked={m === k}
												onclick={() => set(s.id, k)}
												class="h-8 min-w-9 px-2 text-[12px] sm:min-w-12 sm:px-3 font-medium transition-colors {i > 0 ? 'border-l border-line-strong' : ''} {m === k
													? active[k]
													: 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}">{STATUS[k].short}</button
											>
										{/each}
									</div>
								</td>
							</tr>
						{:else}
							<tr><td colspan="4" class="px-5 py-10 text-center text-[13px] text-slate-500">ไม่พบนักเรียนที่ตรงกับ “{q}”</td></tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur">
				<p class="text-[13px] text-slate-500">
					มาเรียน <span class="figure text-[15px]">{counts.present + counts.late}</span> จาก {roster.length} คน
				</p>
				<button class="btn-primary" onclick={save} disabled={saving || (!!saved && !dirty)}><Save size={15} />บันทึกการเช็คชื่อ</button>
			</div>
		</section>
	{:else}
		<div class="card p-10 text-center text-[13px] text-slate-500">เลือกคาบสอนเพื่อเริ่มเช็คชื่อ</div>
	{/if}
</div>
