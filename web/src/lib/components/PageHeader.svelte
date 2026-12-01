<script lang="ts">
	import type { Snippet } from 'svelte';
	let { title, subtitle, actions }: { title: string; subtitle?: string; actions?: Snippet } = $props();
</script>

<div class="mb-7 flex flex-wrap items-end justify-between gap-4">
	<div class="min-w-0">
		<h1 class="text-[24px] leading-tight font-semibold">{title}</h1>
		{#if subtitle}<p class="mt-1.5 text-[13px] text-slate-500">{subtitle}</p>{/if}
	</div>
	{#if actions}<div class="flex flex-wrap gap-2">{@render actions()}</div>{/if}
</div>
