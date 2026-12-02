<script lang="ts">
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { School } from '@lucide/svelte';

	let { variant = 'light' }: { variant?: 'light' | 'dark' } = $props();
	let hasImageError = $state(false);

	$effect(() => {
		// Reset error state whenever a new logo URL is available.
		void schoolStore.logoUrl;
		hasImageError = false;
	});
</script>

{#if schoolStore.logoUrl && !hasImageError}
	<img
		src={schoolStore.logoUrl}
		alt={schoolStore.info.name}
		onerror={() => (hasImageError = true)}
		class="size-10 shrink-0 rounded-xl bg-white object-contain p-1 {'ring-1 ring-ink'}"
	/>
{:else}
	<span
		class="flex size-10 shrink-0 items-center justify-center rounded-xl 'bg-mark-400 text-ink ring-1 ring-ink'"
	>
		<School size={21} />
	</span>
{/if}
<span class="min-w-0 leading-tight">
	<span class="block font-display text-[19px] font-semibold {variant === 'dark' ? 'text-rail-text' : 'text-ink'}">เช็คชื่อ</span>
	<span class="block truncate {variant === 'dark' ? 'text-[13px] text-rail-muted' : 'text-[14px] text-ink-faint'}">{schoolStore.info.name}</span>
</span>
