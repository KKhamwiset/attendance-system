<script lang="ts">
	// Thai Buddhist-era date picker: shadcn's Popover holding shadcn's Calendar (month and year dropdowns).
	import { parseDate, type DateValue } from '@internationalized/date';
	import { CalendarDays } from '@lucide/svelte';
	import * as Popover from './popover/index.js';
	import { Calendar } from './calendar/index.js';
	import { fromDateKey, TODAY_KEY } from '#lib/utils/date.js';

	let {
		value = $bindable(),
		min = '2020-01-01',
		max = TODAY_KEY,
		label = 'เลือกวันที่',
		align = 'right',
		class: className = ''
	}: { value: string; min?: string; max?: string; label?: string; align?: 'left' | 'right'; class?: string } = $props();

	let isOpen = $state(false);
	let placeholder = $state<DateValue | undefined>(undefined);

	function parseDateSafe(dateKey: string | undefined): DateValue | undefined {
		if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
			return undefined;
		}
		try {
			return parseDate(dateKey);
		} catch {
			return undefined;
		}
	}

	const selectedDate = $derived(parseDateSafe(value));
	const minDate = $derived(parseDateSafe(min));
	const maxDate = $derived(parseDateSafe(max));
	const yearOptions = $derived.by(() => {
		const startYear = minDate?.year ?? 2020;
		const endYear = maxDate?.year ?? new Date().getFullYear();
		const length = Math.max(1, endYear - startYear + 1);
		return Array.from({ length }, (_, index) => startYear + index);
	});

	const triggerText = $derived(
		value ? fromDateKey(value).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : label
	);

	const todayTarget = $derived(max < TODAY_KEY ? max : TODAY_KEY);
	const canPickToday = $derived(todayTarget >= min && todayTarget <= max);

	function handleOpenChange(open: boolean) {
		isOpen = open;
		if (open) {
			placeholder = selectedDate ?? maxDate ?? parseDateSafe(TODAY_KEY);
		}
	}

	function handleSelect(next: DateValue | undefined) {
		if (!next) {
			return;
		}
		value = next.toString();
		isOpen = false;
	}

	function pickToday() {
		if (!canPickToday) {
			return;
		}
		value = todayTarget;
		placeholder = parseDateSafe(todayTarget);
		isOpen = false;
	}
</script>

<Popover.Root open={isOpen} onOpenChange={handleOpenChange}>
	<Popover.Trigger class="input flex cursor-pointer items-center gap-2.5 pr-4 text-left {className || 'w-auto'}" aria-label="{label}: {triggerText}">
		<CalendarDays size={18} class="shrink-0 text-mark-400" />
		<span class="whitespace-nowrap">{triggerText}</span>
	</Popover.Trigger>

	<Popover.Content align={align === 'left' ? 'start' : 'end'} class="w-[320px] p-3.5">
		<Calendar
			type="single"
			locale="th-TH"
			captionLayout="dropdown"
			monthFormat="long"
			years={yearOptions}
			yearFormat={(year) => String(year + 543)}
			preventDeselect={true}
			value={selectedDate}
			onValueChange={handleSelect}
			bind:placeholder
			minValue={minDate}
			maxValue={maxDate}
			calendarLabel={label}
		/>

		<div class="mt-3 flex items-center justify-between border-t border-line pt-2.5">
			<button
				type="button"
				class="inline-flex h-10 items-center rounded-lg px-3 text-small font-semibold text-mark-700 transition-colors hover:bg-mark-50 disabled:cursor-not-allowed disabled:opacity-40"
				disabled={!canPickToday}
				onclick={pickToday}
			>
				วันนี้
			</button>
			<Popover.Close class="inline-flex h-10 items-center rounded-lg px-3 text-small font-medium text-ink-faint transition-colors hover:bg-page hover:text-ink">ปิด</Popover.Close>
		</div>
	</Popover.Content>
</Popover.Root>
