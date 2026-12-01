<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { app, PERIODS, periodOf, currentPeriod, STATUS, TODAY, thaiDate, fullName, type Status } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import { ArrowLeft, CheckCheck, Save, CircleCheck, MapPin, Users } from '@lucide/svelte';

	const roomId = $derived(page.url.searchParams.get('room') ?? '');
	const cls = $derived(app.classroom(roomId));
	const roster = $derived(cls ? app.studentsOf(cls.id) : []);

	// Default period (no ?period): the one running now, else the first not yet checked. Picked once so saving doesn't jump.
	const initialPeriod = (() => {
		const id = page.url.searchParams.get('room') ?? '';
		return currentPeriod() ?? PERIODS.find((p) => !app.session(id, p.no))?.no ?? 1;
	})();
	const period = $derived(Number(page.url.searchParams.get('period')) || initialPeriod);
	const saved = $derived(cls ? app.session(cls.id, period) : undefined);

	let marks = $state<Record<string, Status>>({});
	let subjectCode = $state('');
	let dirty = $state(false);

	// Load the saved session (or default everyone to present) whenever room/period changes.
	$effect(() => {
		const base = saved?.records ?? {};
		const next: Record<string, Status> = {};
		for (const s of roster) next[s.id] = base[s.id] ?? 'present';
		marks = next;
		subjectCode = saved?.subjectCode ?? '';
		dirty = false;
	});

	const counts = $derived.by(() => {
		const c: Record<Status, number> = { present: 0, late: 0, absent: 0, leave: 0 };
		for (const v of Object.values(marks)) c[v]++;
		return c;
	});

	// Subject suggestions come from the room's grade (admin keeps the list); typing filters by code or name.
	const gradeSubjects = $derived(cls ? app.subjectsOf(cls.grade) : []);
	const matched = $derived(cls ? app.subjectByCode(cls.grade, subjectCode) : undefined);
	const suggestions = $derived.by(() => {
		const q = subjectCode.trim().toLowerCase();
		return q ? gradeSubjects.filter((s) => s.code.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)) : gradeSubjects;
	});
	function pickSubject(code: string) {
		subjectCode = code;
		dirty = true;
	}

	function pickPeriod(no: number) {
		if (no === period) return;
		if (dirty && !confirm('มีการแก้ไขที่ยังไม่บันทึก ต้องการเปลี่ยนคาบหรือไม่?')) return;
		goto(`/teacher/attendance?room=${roomId}&period=${no}`, { replaceState: true });
	}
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
		if (!cls) return;
		if (!subjectCode.trim()) return app.toast('กรุณากรอกรหัสวิชา', 'err');
		const c = cls;
		const p = period;
		saving = true;
		if (await app.act(() => app.saveSession(c.id, p, subjectCode, $state.snapshot(marks)), `บันทึกการเช็คชื่อ ${c.name} คาบ ${p} แล้ว`)) dirty = false;
		saving = false;
	}

	const order: Status[] = ['present', 'late', 'absent', 'leave'];
	const active: Record<Status, string> = {
		present: 'bg-emerald-600 text-white',
		late: 'bg-mark-400 text-white',
		absent: 'bg-rose-600 text-white',
		leave: 'bg-sky-600 text-white'
	};
	const now = currentPeriod();
</script>

<a href="/teacher" class="mb-4 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-800"><ArrowLeft size={16} />เลือกห้องอื่น</a>

{#if !cls}
	<PageHeader title="เช็คชื่อนักเรียน" subtitle={thaiDate(TODAY)} />
	<div class="card p-10 text-center text-[13px] text-slate-500">ไม่พบห้องเรียน <a href="/teacher" class="text-brand-600 hover:underline">เลือกห้อง</a></div>
{:else}
	<section class="card mx-auto max-w-4xl overflow-hidden">
		<!-- Room + period + subject code -->
		<div class="border-b border-line px-5 pt-5 pb-4">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<h1 class="text-[22px] leading-tight font-semibold">ห้อง {cls.name}</h1>
					<p class="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
						<span>{thaiDate(TODAY)}</span>
						<span class="flex items-center gap-1"><MapPin size={13} />{cls.room}</span>
						<span class="flex items-center gap-1"><Users size={13} />{roster.length} คน</span>
					</p>
				</div>
				{#if saved && !dirty}
					<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200"><CircleCheck size={12} />บันทึกแล้ว · โดย {saved.recordedBy ?? '—'}</span>
				{:else if dirty}
					<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">มีการแก้ไขที่ยังไม่บันทึก</span>
				{:else}
					<span class="chip bg-slate-50 text-slate-600 ring-line-strong">ยังไม่เช็คคาบนี้</span>
				{/if}
			</div>

			<div class="mt-4 grid gap-4">
				<div>
					<p class="label">คาบ</p>
					<div class="grid grid-cols-7 overflow-hidden rounded-lg border border-line-strong" role="radiogroup" aria-label="เลือกคาบ">
						{#each PERIODS as p, i}
							{@const done = !!app.session(cls.id, p.no)}
							<button
								role="radio"
								aria-checked={p.no === period}
								onclick={() => pickPeriod(p.no)}
								title="{p.start}–{p.end}"
								class="relative h-11 text-center transition-colors {i > 0 ? 'border-l border-line-strong' : ''} {p.no === period
									? 'bg-brand-600 text-white'
									: 'bg-white text-slate-600 hover:bg-slate-50'}"
							>
								<span class="block text-[13px] font-semibold">{p.no}</span>
								<span class="mono block text-[10px] {p.no === period ? 'text-brand-100' : 'text-slate-400'}">{p.start}</span>
								{#if done}<span class="absolute top-1 right-1 size-1.5 rounded-full {p.no === period ? 'bg-white' : 'bg-emerald-500'}" aria-label="เช็คแล้ว"></span>{/if}
								{#if p.no === now}<span class="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-mark-400" aria-label="คาบปัจจุบัน"></span>{/if}
							</button>
						{/each}
					</div>
				</div>
				<div>
					<label class="label" for="subject">รหัสวิชา</label>
					<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
						<input
							id="subject"
							class="input mono h-11 w-40 uppercase"
							placeholder="เช่น ค31101"
							maxlength="20"
							autocomplete="off"
							bind:value={subjectCode}
							oninput={() => (dirty = true)}
						/>
						{#if matched}
							<span class="text-[14px] font-medium text-slate-800">{matched.name}</span>
						{:else if subjectCode.trim() && gradeSubjects.length}
							<span class="text-[12px] text-slate-500">ไม่มีในรายวิชาของ ม.{cls.grade} — บันทึกได้ตามที่พิมพ์</span>
						{/if}
					</div>
					{#if !matched && suggestions.length}
						<div class="mt-2 flex flex-wrap gap-1.5" aria-label="รายวิชาของ ม.{cls.grade}">
							{#each suggestions as s (s.id)}
								<button
									type="button"
									class="rounded-md border border-line bg-white px-2.5 py-1 text-left text-[12px] text-slate-600 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-900"
									onclick={() => pickSubject(s.code)}><span class="mono font-medium text-slate-800">{s.code}</span> {s.name}</button
								>
							{/each}
						</div>
					{/if}
				</div>
			</div>

			<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
				<dl class="flex gap-5">
					{#each order as k}
						<div>
							<dt class="flex items-center gap-1.5 text-[11px] text-slate-500"><span class="size-1.5 rounded-full {STATUS[k].dot}"></span>{STATUS[k].label}</dt>
							<dd class="figure text-[22px] leading-tight {counts[k] === 0 ? 'text-slate-300' : ''}">{counts[k]}</dd>
						</div>
					{/each}
				</dl>
				<button class="btn-ghost" onclick={allPresent}><CheckCheck size={15} />มาเรียนทุกคน</button>
			</div>
			<div class="mt-3"><StatusBar {counts} height="h-2" /></div>
		</div>

		<!-- Roster -->
		<div class="overflow-x-auto">
			<table class="w-full">
				<thead>
					<tr><th class="th w-12 pl-4 sm:w-16 sm:pl-5">เลขที่</th><th class="th hidden w-24 md:table-cell">รหัส</th><th class="th">ชื่อ - สกุล</th><th class="th pr-4 text-right sm:pr-5">สถานะ</th></tr>
				</thead>
				<tbody>
					{#each roster as s (s.id)}
						{@const m = marks[s.id]}
						<tr
							class="border-b border-line transition-colors last:border-b-0 {m === 'absent'
								? 'bg-rose-50/50'
								: m === 'late'
									? 'bg-mark-50/60'
									: m === 'leave'
										? 'bg-sky-50/50'
										: 'hover:bg-slate-50/70'}"
						>
							<td class="td mono pl-4 text-slate-500 sm:pl-5">{s.number}</td>
							<td class="td mono hidden text-slate-500 md:table-cell">{s.code}</td>
							<td class="td px-2 font-medium text-slate-800 sm:px-4">{fullName(s)}</td>
							<td class="td pr-4 pl-0 sm:pr-5">
								<div class="ml-auto flex w-fit overflow-hidden rounded-lg border border-line-strong bg-white" role="radiogroup" aria-label="สถานะของ {fullName(s)}">
									{#each order as k, i}
										<button
											role="radio"
											aria-checked={m === k}
											onclick={() => set(s.id, k)}
											class="h-8 min-w-9 px-2 text-[12px] font-medium transition-colors sm:min-w-12 sm:px-3 {i > 0 ? 'border-l border-line-strong' : ''} {m === k
												? active[k]
												: 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}">{STATUS[k].short}</button
										>
									{/each}
								</div>
							</td>
						</tr>
					{:else}
						<tr><td colspan="4" class="px-5 py-10 text-center text-[13px] text-slate-500">ห้องนี้ยังไม่มีนักเรียน</td></tr>
					{/each}
				</tbody>
			</table>
		</div>

		<div class="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-white/95 px-5 py-3 backdrop-blur">
			<p class="text-[13px] text-slate-500">
				คาบ {period} ({periodOf(period).start}–{periodOf(period).end}) · มาเรียน <span class="figure text-[15px]">{counts.present + counts.late}</span> จาก {roster.length} คน
			</p>
			<button class="btn-primary" onclick={save} disabled={saving || !roster.length || (!!saved && !dirty)}><Save size={15} />บันทึกการเช็คชื่อ</button>
		</div>
	</section>
{/if}
