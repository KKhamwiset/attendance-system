<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLTdAttributes } from 'svelte/elements';

	// the house `td` utility (padding, type size); variant="plain" leaves the layout to the caller's classes
	let {
		ref = $bindable(null),
		class: className,
		variant = 'default',
		children,
		...restProps
	}: WithElementRef<HTMLTdAttributes> & { variant?: 'default' | 'plain' } = $props();
</script>

<td bind:this={ref} data-slot="table-cell" class={cn(variant === 'default' && 'td', className)} {...restProps}>
	{@render children?.()}
</td>
