<script lang="ts">
	// shadcn's Table, without its scrolling wrapper: the pages scroll their tables themselves and some headers stick to that scroller.
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLTableAttributes } from 'svelte/elements';

	let { ref = $bindable(null), class: className, children, ...restProps }: WithElementRef<HTMLTableAttributes> = $props();
</script>

<table bind:this={ref} data-slot="table" class={cn(className)} {...restProps}>
	{@render children?.()}
</table>
