<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { cn, type WithoutChildrenOrChild } from "#lib/utils/cn.js";

	let {
		ref = $bindable(null),
		class: className,
		value,
		onchange,
		...restProps
	}: WithoutChildrenOrChild<CalendarPrimitive.MonthSelectProps> = $props();
</script>

<span
	class={cn(
		"relative flex h-(--cell-size) rounded-lg border border-line bg-white has-focus:border-mark-400 min-w-0 flex-1",
		className
	)}
>
	<CalendarPrimitive.MonthSelect
		bind:ref
		class="absolute inset-0 cursor-pointer opacity-0"
		{...restProps}
	>
		{#snippet child({ props, monthItems, selectedMonthItem })}
			<select {...props} {value} {onchange}>
				{#each monthItems as monthItem (monthItem.value)}
					<option
						value={monthItem.value}
						selected={value !== undefined
							? monthItem.value === value
							: monthItem.value === selectedMonthItem?.value}
					>
						{monthItem.label}
					</option>
				{/each}
			</select>
			<span
				class="flex w-full min-w-0 items-center justify-between gap-1 ps-2.5 pe-1.5 text-small font-semibold text-ink select-none [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-ink-faint"
				aria-hidden="true"
			>
				{monthItems.find((item) => item.value === value)?.label || selectedMonthItem?.label}
				<ChevronDownIcon />
			</span>
		{/snippet}
	</CalendarPrimitive.MonthSelect>
</span>
