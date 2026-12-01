<script lang="ts">
	// Date field with a scroll-wheel picker (day · month · Buddhist-era year). Popover on desktop, bottom sheet on phones.
	import { CalendarDays } from '@lucide/svelte';
	import { fromDateKey, toDateKey, TODAY_KEY } from '#lib/store.svelte.js';

	let {
		value = $bindable(),
		min = '2020-01-01',
		max = TODAY_KEY,
		label = 'เลือกวันที่',
		align = 'right'
	}: { value: string; min?: string; max?: string; label?: string; align?: 'left' | 'right' } = $props();

	const MONTH_NAMES = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
	const ITEM_HEIGHT = 44;
	const VISIBLE_ITEMS = 5;
	const PADDING = ((VISIBLE_ITEMS - 1) / 2) * ITEM_HEIGHT;

	let isOpen = $state(false);
	let draftYear = $state(2026);
	let draftMonth = $state(0); // 0–11
	let draftDay = $state(1);

	const minYear = $derived(fromDateKey(min).getFullYear());
	const maxYear = $derived(fromDateKey(max).getFullYear());
	const years = $derived(Array.from({ length: maxYear - minYear + 1 }, (_, index) => minYear + index));
	const daysInMonth = $derived(new Date(draftYear, draftMonth + 1, 0).getDate());
	const days = $derived(Array.from({ length: daysInMonth }, (_, index) => index + 1));
	const draftKey = $derived(toDateKey(new Date(draftYear, draftMonth, Math.min(draftDay, daysInMonth))));
	const isOutOfRange = (dateKey: string) => dateKey < min || dateKey > max;

	const triggerText = $derived(
		value ? fromDateKey(value).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : label
	);
	const draftText = $derived(fromDateKey(draftKey).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));

	function setDraft(dateKey: string) {
		const date = fromDateKey(dateKey);
		draftYear = date.getFullYear();
		draftMonth = date.getMonth();
		draftDay = date.getDate();
	}
	function open() {
		setDraft(value || max);
		isOpen = true;
	}
	function confirm() {
		value = draftKey;
		isOpen = false;
	}

	// Keep the draft valid: a shorter month pulls the day in, and a date past max/min rolls back to the limit.
	$effect(() => {
		if (!isOpen) return;
		if (draftDay > daysInMonth) draftDay = daysInMonth;
		else if (draftKey > max) setDraft(max);
		else if (draftKey < min) setDraft(min);
	});

	/** Scroll-snap wheel: reports the centred item once scrolling settles, and follows outside changes. */
	function wheel(node: HTMLElement, params: { index: number; pick: (index: number) => void }) {
		let current = params;
		let settleTimer: ReturnType<typeof setTimeout>;
		const settle = () => {
			const index = Math.round(node.scrollTop / ITEM_HEIGHT);
			if (index !== current.index) current.pick(index);
			else node.scrollTo({ top: index * ITEM_HEIGHT, behavior: 'smooth' });
		};
		const onScroll = () => {
			clearTimeout(settleTimer);
			settleTimer = setTimeout(settle, 110);
		};
		node.addEventListener('scroll', onScroll, { passive: true });
		requestAnimationFrame(() => node.scrollTo({ top: current.index * ITEM_HEIGHT }));
		return {
			update(next: typeof params) {
				current = next;
				if (Math.round(node.scrollTop / ITEM_HEIGHT) !== next.index) node.scrollTo({ top: next.index * ITEM_HEIGHT, behavior: 'smooth' });
			},
			destroy() {
				clearTimeout(settleTimer);
				node.removeEventListener('scroll', onScroll);
			}
		};
	}
	function onWheelKey(event: KeyboardEvent, index: number, count: number, pick: (index: number) => void) {
		if (event.key === 'ArrowUp' && index > 0) pick(index - 1);
		else if (event.key === 'ArrowDown' && index < count - 1) pick(index + 1);
		else if (event.key === 'Enter') confirm();
		else return;
		event.preventDefault();
	}
</script>

<svelte:window onkeydown={(event) => isOpen && event.key === 'Escape' && (isOpen = false)} />

{#snippet wheelColumn(
	name: string,
	items: { label: string; isDisabled: boolean }[],
	index: number,
	pick: (index: number) => void,
	valueText: string
)}
	<div
		class="wheel relative min-w-0 overflow-y-auto overscroll-contain"
		style="height:{ITEM_HEIGHT * VISIBLE_ITEMS}px;padding-block:{PADDING}px"
		use:wheel={{ index, pick }}
		role="spinbutton"
		tabindex="0"
		aria-label={name}
		aria-valuenow={index}
		aria-valuetext={valueText}
		onkeydown={(event) => onWheelKey(event, index, items.length, pick)}
	>
		{#each items as item, itemIndex}
			<button
				type="button"
				tabindex="-1"
				class="flex h-11 w-full snap-center items-center justify-center text-[17px] tabular-nums transition-colors
				{itemIndex === index ? 'font-semibold text-ink' : item.isDisabled ? 'text-ink-faint/35' : 'text-ink-faint'}"
				onclick={() => pick(itemIndex)}>{item.label}</button
			>
		{/each}
	</div>
{/snippet}

<div class="relative inline-block">
	<button type="button" class="input flex w-auto items-center gap-2.5 pr-4 text-left" aria-haspopup="dialog" aria-expanded={isOpen} aria-label="{label}: {triggerText}" onclick={open}>
		<CalendarDays size={18} class="shrink-0 text-brand-600" />
		<span class="whitespace-nowrap">{triggerText}</span>
	</button>

	{#if isOpen}
		<button class="fixed inset-0 z-40 cursor-default bg-ink/30 sm:bg-transparent" aria-label="ปิด" tabindex="-1" onclick={() => (isOpen = false)}></button>
		<div
			class="reveal z-50 border border-line bg-white p-4 shadow-[0_18px_40px_-12px_rgba(74,35,39,0.35)]
			max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:rounded-t-2xl max-sm:pb-6
			sm:absolute sm:top-full sm:mt-2 sm:w-[340px] sm:rounded-xl {align === 'right' ? 'sm:right-0' : 'sm:left-0'}"
			role="dialog"
			aria-label={label}
		>
			<p class="mb-3 text-center font-display text-[17px] font-semibold text-ink">{draftText}</p>
			<div class="relative grid grid-cols-[1fr_1.7fr_1.2fr] gap-1">
				<!-- the selection band behind the centred row -->
				<div class="pointer-events-none absolute inset-x-0 rounded-lg border border-brand-200 bg-brand-50" style="top:{PADDING}px;height:{ITEM_HEIGHT}px"></div>
				{@render wheelColumn(
					'วัน',
					days.map((day) => ({ label: String(day), isDisabled: isOutOfRange(toDateKey(new Date(draftYear, draftMonth, day))) })),
					Math.min(draftDay, daysInMonth) - 1,
					(index) => (draftDay = index + 1),
					`วันที่ ${Math.min(draftDay, daysInMonth)}`
				)}
				{@render wheelColumn(
					'เดือน',
					MONTH_NAMES.map((monthName, month) => ({
						label: monthName,
						isDisabled: isOutOfRange(toDateKey(new Date(draftYear, month, 1))) && isOutOfRange(toDateKey(new Date(draftYear, month + 1, 0)))
					})),
					draftMonth,
					(index) => (draftMonth = index),
					MONTH_NAMES[draftMonth]!
				)}
				{@render wheelColumn(
					'ปี (พ.ศ.)',
					years.map((year) => ({ label: String(year + 543), isDisabled: false })),
					years.indexOf(draftYear),
					(index) => (draftYear = years[index]!),
					`พ.ศ. ${draftYear + 543}`
				)}
			</div>
			<div class="mt-4 flex gap-2">
				<button type="button" class="btn-ghost flex-1" onclick={() => setDraft(max < TODAY_KEY ? max : TODAY_KEY)}>วันนี้</button>
				<button type="button" class="btn-primary flex-1" onclick={confirm}>ตกลง</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.wheel {
		scroll-snap-type: y mandatory;
		scrollbar-width: none;
		mask-image: linear-gradient(to bottom, transparent, black 34%, black 66%, transparent);
	}
	.wheel::-webkit-scrollbar {
		display: none;
	}
	.wheel:focus-visible {
		outline-offset: -2px;
		border-radius: 8px;
	}
</style>
