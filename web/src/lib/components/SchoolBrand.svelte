<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import { School } from '@lucide/svelte';

	let { variant = 'light' }: { variant?: 'light' | 'dark' } = $props();
	let hasImageError = $state(false);

	$effect(() => {
		// Reset error state whenever a new logo URL is available.
		void app.schoolLogoUrl;
		hasImageError = false;
	});
</script>

{#if app.schoolLogoUrl && !hasImageError}
	<img
		src={app.schoolLogoUrl}
		alt={app.school.name}
		onerror={() => (hasImageError = true)}
		class="size-10 shrink-0 rounded-xl bg-white object-contain p-1 {variant === 'dark' ? 'ring-1 ring-white/20' : 'ring-1 ring-line'}"
	/>
{:else}
	<span
		class="flex size-10 shrink-0 items-center justify-center rounded-xl {variant === 'dark' ? 'bg-mark-400 text-white' : 'bg-rail text-mark-400'}"
	>
		<School size={21} />
	</span>
{/if}
<span class="min-w-0 leading-tight">
	<span class="block font-display text-[19px] font-semibold {variant === 'dark' ? 'text-white' : 'text-ink'}">เช็คชื่อ</span>
	<span class="block truncate {variant === 'dark' ? 'text-[13px] text-rail-muted' : 'text-[14px] text-ink-faint'}">{app.school.name}</span>
</span>
