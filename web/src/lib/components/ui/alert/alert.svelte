<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLAttributes } from 'svelte/elements';

	// shadcn's Alert in the house error look (the only alert the app shows): a pale red box with dark red text.
	let { ref = $bindable(null), class: className, children, ...restProps }: WithElementRef<HTMLAttributes<HTMLDivElement>> = $props();
</script>

<div bind:this={ref} data-slot="alert" role="alert" class={cn('rounded-lg bg-absent-50 px-3 py-2 text-body text-absent-ink', className)} {...restProps}>
	{@render children?.()}
</div>
