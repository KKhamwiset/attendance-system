<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { cn, type WithoutChildrenOrChild } from "#lib/utils/cn.js";

	let {
		ref = $bindable(null),
		class: className,
		value,
		...restProps
	}: WithoutChildrenOrChild<CalendarPrimitive.YearSelectProps> = $props();
</script>

<span
	class={cn(
		"relative flex h-(--cell-size) rounded-lg border border-line bg-white has-focus:border-mark-400 w-[82px] shrink-0 tabular-nums",
		className
	)}
>
	<CalendarPrimitive.YearSelect
		bind:ref
		class="absolute inset-0 cursor-pointer opacity-0"
		{...restProps}
	>
		{#snippet child({ props, yearItems, selectedYearItem })}
			<select {...props} {value}>
				{#each yearItems as yearItem (yearItem.value)}
					<option
						value={yearItem.value}
						selected={value !== undefined
							? yearItem.value === value
							: yearItem.value === selectedYearItem?.value}
					>
						{yearItem.label}
					</option>
				{/each}
			</select>
			<span
				class="flex w-full min-w-0 items-center justify-between gap-1 ps-2.5 pe-1.5 text-small font-semibold text-ink select-none [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-faint"
				aria-hidden="true"
			>
				{yearItems.find((item) => item.value === value)?.label || selectedYearItem?.label || value}
				<ChevronDownIcon />
			</span>
		{/snippet}
	</CalendarPrimitive.YearSelect>
</span>
