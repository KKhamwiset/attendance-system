<script lang="ts">
	// Proportional bar of attendance statuses (present / late / absent / leave).
	import { STATUS, type Status } from '#lib/store.svelte.js';
	let { counts, height = 'h-1.5' }: { counts: Record<Status, number>; height?: string } = $props();
	const order: Status[] = ['present', 'late', 'absent', 'leave'];
	const total = $derived(order.reduce((n, k) => n + counts[k], 0));
</script>

<div class="flex {height} w-full overflow-hidden rounded-full bg-slate-100" role="img" aria-label={order.map((k) => `${STATUS[k].label} ${counts[k]}`).join(', ')}>
	{#each order as k}
		{#if counts[k]}<div class={STATUS[k].dot} style="width:{(counts[k] / total) * 100}%"></div>{/if}
	{/each}
</div>
