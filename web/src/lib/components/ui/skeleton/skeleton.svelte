<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLAttributes } from 'svelte/elements';

	// shadcn's Skeleton, drawn with the house `.skeleton` utility (a blush block with a slow light sweep).
	let { ref = $bindable(null), class: className, ...restProps }: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<div bind:this={ref} data-slot="skeleton" class={cn('skeleton', className)} {...restProps}></div>
