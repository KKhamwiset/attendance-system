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

	import { apiClient } from '#lib/stores/api.svelte.js';

	let hasError = $state(false);
	/** What the <img> shows: the URL itself, or a blob URL for photos that need the sign-in token. */
	let imageUrl = $state<string | null>(null);

	$effect(() => {
		hasError = false;
		imageUrl = null;
		if (!src) {
			return;
		}
		// Student photos are private: an <img> can't send the Authorization header, so fetch them with it.
		if (!src.includes('/avatar/student/')) {
			imageUrl = src;
			return;
		}
		let objectUrl: string | null = null;
		let isCurrent = true;
		fetch(src, { headers: apiClient.token ? { authorization: `Bearer ${apiClient.token}` } : {} })
			.then((response) => (response.ok ? response.blob() : Promise.reject()))
			.then((blob) => {
				if (!isCurrent) {
					return;
				}
				objectUrl = URL.createObjectURL(blob);
				imageUrl = objectUrl;
			})
			.catch(() => isCurrent && (hasError = true));
		return () => {
			isCurrent = false;
			if (objectUrl) {
				URL.revokeObjectURL(objectUrl);
			}
		};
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
		tone === 'rail' ? 'bg-mark-300 text-ink ring-1 ring-ink' : 'bg-brand-100 text-brand-700 ring-1 ring-brand-200/70'
	);
	const initial = $derived(name.trim().slice(0, 1) || '?');
</script>

{#if imageUrl && !hasError}
	<img
		src={imageUrl}
		alt={name || 'รูปโปรไฟล์'}
		onerror={() => (hasError = true)}
		class="shrink-0 rounded-full object-cover {sizeClass} {tone === 'rail' ? 'ring-1 ring-ink' : 'ring-1 ring-line'}"
	/>
{:else}
	<span class="flex shrink-0 items-center justify-center rounded-full font-display font-semibold {sizeClass} {fallbackClass}">
		{initial}
	</span>
{/if}
