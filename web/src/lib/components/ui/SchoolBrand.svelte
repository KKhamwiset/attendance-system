<script lang="ts">
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { School } from '@lucide/svelte';

	// lg: the sign-in pages, where the school is the headline
	let { variant = 'light', size = 'md' }: { variant?: 'light' | 'dark'; size?: 'md' | 'lg' } = $props();
	let hasImageError = $state(false);
	const markSize = $derived(size === 'lg' ? 'size-14 rounded-2xl' : 'size-10 rounded-xl');

	$effect(() => {
		// Reset error state whenever a new logo URL is available.
		void schoolStore.logoUrl;
		hasImageError = false;
	});
</script>

{#if schoolStore.logoUrl && !hasImageError}
	<img
		src={schoolStore.logoUrl}
		alt=""
		onerror={() => (hasImageError = true)}
		class="{markSize} shrink-0 bg-white object-contain p-1 ring-1 ring-ink"
	/>
{:else}
	<span class="flex {markSize} shrink-0 items-center justify-center bg-mark-400 text-ink ring-1 ring-ink">
		<School size={size === 'lg' ? 28 : 21} />
	</span>
{/if}
<!-- the school name leads; the product name sits under it -->
<span class="min-w-0 leading-tight">
	<span
		class="line-clamp-2 font-display font-semibold {size === 'lg' ? 'text-[21px]' : 'text-lead'} {variant === 'dark'
			? 'text-rail-text'
			: 'text-ink'}">{schoolStore.info.name}</span
	>
	<span class="mt-0.5 block {variant === 'dark' ? 'text-caption text-rail-muted' : 'text-caption text-ink-faint'}">ระบบ IT บริหารสถานศึกษา</span>
</span>
