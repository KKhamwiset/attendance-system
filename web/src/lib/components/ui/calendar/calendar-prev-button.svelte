<script lang="ts">
	import { Calendar as CalendarPrimitive } from "bits-ui";
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import { cn, type WithoutChildrenOrChild } from "#lib/utils/cn.js";

	// bits-ui labels the button in English and wins over an aria-label prop, so the button is drawn here with a Thai one
	let {
		ref = $bindable(null),
		class: className,
		...restProps
	}: WithoutChildrenOrChild<CalendarPrimitive.PrevButtonProps> = $props();
</script>

<CalendarPrimitive.PrevButton bind:ref {...restProps}>
	{#snippet child({ props })}
		<button {...props} aria-label="เดือนก่อนหน้า" class={cn("flex size-(--cell-size) shrink-0 cursor-pointer items-center justify-center rounded-lg border border-line bg-white text-ink-soft transition-colors select-none hover:bg-page hover:text-ink disabled:cursor-not-allowed disabled:opacity-35", className)}>
			<ChevronLeftIcon size={18} />
		</button>
	{/snippet}
</CalendarPrimitive.PrevButton>
