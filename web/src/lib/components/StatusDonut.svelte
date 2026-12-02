<script lang="ts">
	// Donut chart of attendance statuses, with the attendance rate (or the hovered status) in the middle.
	import type { Status } from '#lib/types.js';
	import { STATUS, getAttendanceRate } from '#lib/utils/attendance.js';
	/** `showLegend={false}`: a small donut for grids (centre text only). */
	let { counts, size = 220, showLegend = true }: { counts: Record<Status, number>; size?: number; showLegend?: boolean } = $props();

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const STROKE_CLASS: Record<Status, string> = {
		present: 'stroke-present',
		late: 'stroke-late',
		absent: 'stroke-absent',
		leave: 'stroke-leave'
	};
	const RADIUS = 80;
	const STROKE_WIDTH = 28;
	const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
	/** Surface gap between segments, in px along the ring. */
	const GAP = 3;

	const total = $derived(STATUS_ORDER.reduce((sum, status) => sum + counts[status], 0));
	const segments = $derived.by(() => {
		const visible = STATUS_ORDER.filter((status) => counts[status] > 0);
		const gap = visible.length > 1 ? GAP : 0;
		let offset = 0;
		return visible.map((status) => {
			const length = (counts[status] / total) * CIRCUMFERENCE;
			const segment = { status, dash: Math.max(length - gap, 1), offset };
			offset += length;
			return segment;
		});
	});
	const percentOf = (status: Status) => (total ? Math.round((counts[status] / total) * 100) : 0);

	let hoveredStatus = $state<Status | null>(null);
	const rate = $derived(getAttendanceRate(counts));
</script>

<div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-5">
	<div class="relative shrink-0" style="width:{size}px;height:{size}px">
		<svg viewBox="0 0 200 200" class="size-full -rotate-90" role="img" aria-label={STATUS_ORDER.map((status) => `${STATUS[status].label} ${counts[status]} ครั้ง (${percentOf(status)}%)`).join(', ')}>
			<circle cx="100" cy="100" r={RADIUS} fill="none" stroke-width={STROKE_WIDTH} class="stroke-page" />
			{#each segments as segment, segmentIndex (segment.status)}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<circle
					cx="100"
					cy="100"
					r={RADIUS}
					fill="none"
					stroke-width={hoveredStatus === segment.status ? STROKE_WIDTH + 6 : STROKE_WIDTH}
					stroke-dasharray="{segment.dash} {CIRCUMFERENCE}"
					stroke-dashoffset={-segment.offset}
					style="animation-delay:{segmentIndex * 90}ms"
					class="ring-draw {STROKE_CLASS[segment.status]} cursor-default transition-[stroke-width,opacity] {hoveredStatus && hoveredStatus !== segment.status ? 'opacity-40' : ''}"
					onmouseenter={() => (hoveredStatus = segment.status)}
					onmouseleave={() => (hoveredStatus = null)}
				/>
			{/each}
		</svg>
		<div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
			{#if total === 0}
				<span class="text-[14px] text-ink-faint">ยังไม่มีข้อมูล</span>
			{:else if !showLegend}
				<span class="figure text-[24px] leading-none">{hoveredStatus ? percentOf(hoveredStatus) : rate}%</span>
				<span class="mt-0.5 text-[12px] text-ink-faint">{hoveredStatus ? STATUS[hoveredStatus].label : 'มาเรียน'}</span>
			{:else if hoveredStatus}
				<span class="figure text-[34px] leading-none">{percentOf(hoveredStatus)}%</span>
				<span class="mt-1 text-[15px] text-ink-soft">{STATUS[hoveredStatus].label}</span>
				<span class="text-[13px] text-ink-faint">{counts[hoveredStatus].toLocaleString('th-TH')} ครั้ง</span>
			{:else}
				<span class="figure text-[40px] leading-none">{rate === null ? '–' : `${rate}%`}</span>
				<span class="mt-1 text-[14px] text-ink-faint">มาเรียน (มา + สาย)</span>
			{/if}
		</div>
	</div>

	{#if showLegend}
	<ul class="min-w-48 space-y-1" aria-label="สัดส่วนสถานะ">
		{#each STATUS_ORDER as status}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<li
				class="flex items-center gap-3 rounded-lg px-2 py-1.5 {hoveredStatus === status ? 'bg-page' : ''}"
				onmouseenter={() => (hoveredStatus = status)}
				onmouseleave={() => (hoveredStatus = null)}
			>
				<span class="size-3 shrink-0 rounded-sm {STATUS[status].dotClass}"></span>
				<span class="flex-1 text-[16px] text-ink-soft">{STATUS[status].label}</span>
				<span class="figure text-[18px]">{counts[status].toLocaleString('th-TH')}</span>
				<span class="w-12 text-right text-[14px] text-ink-faint tabular-nums">{percentOf(status)}%</span>
			</li>
		{/each}
	</ul>
	{/if}
</div>
