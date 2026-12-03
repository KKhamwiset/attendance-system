<script lang="ts">
	// Thai Buddhist-era calendar date picker built on Bits UI Popover (Portaled) + Calendar.
	import { Popover, Calendar } from 'bits-ui';
	import { parseDate, type DateValue } from '@internationalized/date';
	import { CalendarDays, ChevronLeft, ChevronRight } from '@lucide/svelte';
	import { fromDateKey, TODAY_KEY } from '#lib/utils/date.js';

	let {
		value = $bindable(),
		min = '2020-01-01',
		max = TODAY_KEY,
		label = 'เลือกวันที่',
		align = 'right'
	}: { value: string; min?: string; max?: string; label?: string; align?: 'left' | 'right' } = $props();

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
	<Popover.Trigger
		class="input flex w-auto cursor-pointer items-center gap-2.5 pr-4 text-left"
		aria-label="{label}: {triggerText}"
	>
		<CalendarDays size={18} class="shrink-0 text-mark-400" />
		<span class="whitespace-nowrap">{triggerText}</span>
	</Popover.Trigger>

	<Popover.Portal>
		<Popover.Content
			sideOffset={8}
			collisionPadding={12}
			align={align === 'left' ? 'start' : 'end'}
			class="reveal z-50 w-[320px] rounded-xl border border-line bg-white p-3.5 shadow-pop outline-none"
		>
			<Calendar.Root
				type="single"
				locale="th-TH"
				weekdayFormat="short"
				preventDeselect={true}
				value={selectedDate}
				onValueChange={handleSelect}
				bind:placeholder
				minValue={minDate}
				maxValue={maxDate}
				calendarLabel={label}
			>
				{#snippet children({ months, weekdays })}
					<Calendar.Header class="mb-3 flex items-center justify-between gap-1.5">
						<Calendar.PrevButton
							class="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-ink-soft transition-colors hover:bg-page hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
							aria-label="เดือนก่อนหน้า"
						>
							<ChevronLeft size={18} />
						</Calendar.PrevButton>

						<div class="flex min-w-0 flex-1 items-center justify-center gap-1.5">
							<Calendar.MonthSelect
								aria-label="เลือกเดือน"
								class="h-10 min-w-0 flex-1 cursor-pointer rounded-lg border border-line bg-white px-2 text-[14px] font-semibold text-ink outline-none focus:border-mark-400"
							/>
							<Calendar.YearSelect
								aria-label="เลือกปี (พ.ศ.)"
								years={yearOptions}
								yearFormat={(year) => String(year + 543)}
								class="h-10 w-[82px] shrink-0 cursor-pointer rounded-lg border border-line bg-white px-2 text-[14px] font-semibold text-ink tabular-nums outline-none focus:border-mark-400"
							/>
						</div>

						<Calendar.NextButton
							class="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-ink-soft transition-colors hover:bg-page hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
							aria-label="เดือนถัดไป"
						>
							<ChevronRight size={18} />
						</Calendar.NextButton>
					</Calendar.Header>

					{#each months as month (month.value.toString())}
						<Calendar.Grid class="w-full border-collapse select-none">
							<Calendar.GridHead>
								<Calendar.GridRow class="mb-1 grid grid-cols-7">
									{#each weekdays as weekday, index (index)}
										<Calendar.HeadCell class="py-1 text-center text-[13px] font-semibold text-ink-faint">
											{weekday}
										</Calendar.HeadCell>
									{/each}
								</Calendar.GridRow>
							</Calendar.GridHead>
							<Calendar.GridBody class="space-y-1">
								{#each month.weeks as weekDates, weekIndex (weekIndex)}
									<Calendar.GridRow class="grid grid-cols-7">
										{#each weekDates as date (date.toString())}
											<Calendar.Cell {date} month={month.value} class="p-0.5 text-center">
												<Calendar.Day
													class="inline-flex h-10 w-full cursor-pointer items-center justify-center rounded-lg text-[14px] font-medium text-ink tabular-nums transition-colors
													hover:bg-mark-50 hover:text-mark-700
													data-[today]:font-semibold data-[today]:ring-1 data-[today]:ring-mark-400/70
													data-[selected]:bg-mark-400 data-[selected]:font-semibold data-[selected]:text-ink data-[selected]:ring-0
													data-[outside-month]:opacity-35
													data-[disabled]:pointer-events-none data-[disabled]:opacity-25"
												/>
											</Calendar.Cell>
										{/each}
									</Calendar.GridRow>
								{/each}
							</Calendar.GridBody>
						</Calendar.Grid>
					{/each}

					<div class="mt-3 flex items-center justify-between border-t border-line pt-2.5">
						<button
							type="button"
							class="inline-flex h-10 items-center rounded-lg px-3 text-[14px] font-semibold text-mark-700 transition-colors hover:bg-mark-50 disabled:cursor-not-allowed disabled:opacity-40"
							disabled={!canPickToday}
							onclick={pickToday}
						>
							วันนี้
						</button>
						<button
							type="button"
							class="inline-flex h-10 items-center rounded-lg px-3 text-[14px] font-medium text-ink-faint transition-colors hover:bg-page hover:text-ink"
							onclick={() => (isOpen = false)}
						>
							ปิด
						</button>
					</div>
				{/snippet}
			</Calendar.Root>
		</Popover.Content>
	</Popover.Portal>
</Popover.Root>
