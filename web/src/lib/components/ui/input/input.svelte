<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLInputAttributes } from 'svelte/elements';

	// shadcn's Input, drawn with the house `.input` utility in layout.css (file pickers stay native and hidden).
	let { ref = $bindable(null), value = $bindable(), class: className, ...restProps }: WithElementRef<HTMLInputAttributes, HTMLInputElement> = $props();
</script>

<input bind:this={ref} bind:value data-slot="input" class={cn('input', className)} {...restProps} />
