<script lang="ts">
	import type { Snippet } from 'svelte';
	let { children }: { children: Snippet } = $props();
</script>

<!-- Hairline grid: the 1px gap shows the border colour between cells. -->
<div class="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line xl:grid-cols-4">
	{@render children()}
</div>
