<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLThAttributes } from 'svelte/elements';

	// the house `th` utility (padding, type size); variant="plain" leaves the layout to the caller's classes
	let {
		ref = $bindable(null),
		class: className,
		variant = 'default',
		children,
		...restProps
	}: WithElementRef<HTMLThAttributes> & { variant?: 'default' | 'plain' } = $props();
</script>

<th bind:this={ref} data-slot="table-head" class={cn(variant === 'default' && 'th', className)} {...restProps}>
	{@render children?.()}
</th>
