<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import { cn } from "#lib/utils/cn.js";

	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: CalendarPrimitive.DayProps = $props();
</script>

<CalendarPrimitive.Day
	bind:ref
	class={cn(
		"inline-flex h-(--cell-size) w-full cursor-pointer items-center justify-center rounded-lg text-small font-medium text-ink tabular-nums transition-colors select-none hover:bg-mark-50 hover:text-mark-700",
		"data-[today]:font-semibold data-[today]:ring-1 data-[today]:ring-mark-400/70",
		"data-[selected]:bg-mark-400 data-[selected]:font-semibold data-[selected]:text-ink data-[selected]:ring-0",
		"data-[outside-month]:opacity-35 data-[disabled]:pointer-events-none data-[disabled]:opacity-25 data-[unavailable]:line-through",
		className
	)}
	{...restProps}
/>
