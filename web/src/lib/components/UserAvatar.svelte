<script lang="ts">
	let {
		src = null,
		name = '',
		size = 'md',
		tone = 'brand'
	}: {
		src?: string | null;
		name?: string;
		size?: 'sm' | 'md' | 'lg' | 'xl';
		tone?: 'brand' | 'rail';
	} = $props();

	let hasError = $state(false);

	$effect(() => {
		void src;
		hasError = false;
	});

	const sizeClass = $derived(
		size === 'sm'
			? 'size-8 text-[13px]'
			: size === 'lg'
				? 'size-14 text-[22px]'
				: size === 'xl'
					? 'size-24 text-[34px]'
					: 'size-10 text-[16px]'
	);
	const fallbackClass = $derived(
		tone === 'rail' ? 'bg-brand-500 text-white ring-1 ring-white/15' : 'bg-brand-100 text-brand-700 ring-1 ring-brand-200/70'
	);
	const initial = $derived(name.trim().slice(0, 1) || '?');
</script>

{#if src && !hasError}
	<img
		{src}
		alt={name || 'รูปโปรไฟล์'}
		onerror={() => (hasError = true)}
		class="shrink-0 rounded-full object-cover {sizeClass} {tone === 'rail' ? 'ring-2 ring-white/25' : 'ring-1 ring-line'}"
	/>
{:else}
	<span class="flex shrink-0 items-center justify-center rounded-full font-display font-semibold {sizeClass} {fallbackClass}">
		{initial}
	</span>
{/if}
