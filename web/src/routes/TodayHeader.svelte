<script lang="ts">
	// Header date: a small calendar leaf, the full Thai date, and where the school day is right now (live).
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { formatPeriodLabel } from '#lib/utils/attendance.js';
	import { TODAY, toDateKey } from '#lib/utils/date.js';

	let now = $state(new Date());
	$effect(() => {
		const timer = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(timer);
	});

	const weekday = TODAY.toLocaleDateString('th-TH', { weekday: 'long' });
	const dayMonthYear = TODAY.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
	const shortMonth = TODAY.toLocaleDateString('th-TH', { month: 'short' });

	const sortedPeriods = $derived([...academicStore.periods].sort((first, second) => first.start.localeCompare(second.start)));
	/** What the school day is doing at this minute. */
	const dayState = $derived.by(() => {
		const todayHoliday = academicStore.getHoliday(toDateKey(TODAY));
		if (todayHoliday) {
			return { tone: 'quiet', text: `วันหยุดโรงเรียน · ${todayHoliday.name}` } as const;
		}
		if (toDateKey(now) !== toDateKey(TODAY)) {
			return { tone: 'quiet', text: 'วันหยุด · แสดงข้อมูลวันเรียนถัดไป' } as const;
		}
		const time = now.toTimeString().slice(0, 5);
		const running = sortedPeriods.find((period) => time >= period.start && time < period.end);
		if (running) {
			return { tone: 'live', text: `${formatPeriodLabel(running.number)} · ถึง ${running.end}` } as const;
		}
		const next = sortedPeriods.find((period) => time < period.start);
		if (!next) {
			return { tone: 'quiet', text: sortedPeriods.length ? 'เลิกเรียนแล้ว' : 'ยังไม่ได้ตั้งคาบเรียน' } as const;
		}
		const nextLabel = formatPeriodLabel(next.number);
		return {
			tone: 'quiet',
			text: next === sortedPeriods[0] ? `ก่อนเข้าเรียน · ${nextLabel} เริ่ม ${next.start}` : `พัก · ${nextLabel} เริ่ม ${next.start}`
		} as const;
	});
</script>

<div class="flex min-w-0 items-center gap-3">
	<!-- calendar leaf -->
	<span class="flex w-11 shrink-0 flex-col overflow-hidden rounded-lg border border-ink bg-white text-center shadow-leaf" aria-hidden="true">
		<span class="border-b border-ink bg-mark-400 py-px text-[11px] leading-4 font-semibold text-ink">{shortMonth}</span>
		<span class="font-display text-[19px] leading-7 font-semibold text-ink">{TODAY.getDate()}</span>
	</span>
	<span class="min-w-0 leading-tight">
		<span class="block text-caption text-ink-faint">{weekday}</span>
		<span class="block truncate font-display text-lead font-semibold text-ink">{dayMonthYear}</span>
	</span>
	<span
		class="ml-1 hidden items-center gap-2 rounded-full px-3 py-1 text-small font-medium sm:inline-flex {dayState.tone === 'live'
			? 'bg-mark-50 text-ink ring-1 ring-mark-300'
			: 'bg-page text-ink-soft'}"
		aria-live="polite"
	>
		{#if dayState.tone === 'live'}
			<span class="relative flex size-2">
				<span class="absolute inset-0 animate-ping rounded-full bg-mark-400 opacity-60 motion-reduce:hidden"></span>
				<span class="relative size-2 rounded-full bg-mark-500"></span>
			</span>
		{/if}
		{dayState.text}
	</span>
</div>
