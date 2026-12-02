<script lang="ts">
	// Proportional bar of attendance statuses (present / late / absent / leave).
	import type { Status } from '#lib/types.js';
	import { STATUS } from '#lib/utils/attendance.js';
	let { counts, height = 'h-1.5' }: { counts: Record<Status, number>; height?: string } = $props();
	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const total = $derived(STATUS_ORDER.reduce((sum, status) => sum + counts[status], 0));
</script>

<div
	class="flex {height} w-full overflow-hidden rounded-full bg-page"
	role="img"
	aria-label={STATUS_ORDER.map((status) => `${STATUS[status].label} ${counts[status]}`).join(', ')}
>
	{#each STATUS_ORDER as status}
		{#if counts[status]}<div class={STATUS[status].dotClass} style="width:{(counts[status] / total) * 100}%"></div>{/if}
	{/each}
</div>
