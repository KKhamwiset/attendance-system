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
	import * as Avatar from './avatar/index.js';

	/** What the <img> shows: the URL itself, or a blob URL for photos that need the sign-in token. */
	let imageUrl = $state<string | null>(null);

	$effect(() => {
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
		const controller = new AbortController();
		apiClient
			.fetchBlob(src, controller.signal)
			.then((blob) => {
				if (!isCurrent) {
					return;
				}
				objectUrl = URL.createObjectURL(blob);
				imageUrl = objectUrl;
			})
			.catch(() => {
				// the fallback initial stays
			});
		return () => {
			isCurrent = false;
			controller.abort();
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
	const THAI_NAME_PREFIX = /^(?:เด็กชาย|เด็กหญิง|นางสาว|ด\.ช\.|ด\.ญ\.|น\.ส\.|นาง|นาย|ครู)\s*/;
	const initial = $derived.by(() => {
		const cleaned = name.trim().replace(THAI_NAME_PREFIX, '').trim();
		return (cleaned || name.trim()).slice(0, 1) || '?';
	});
</script>

<!-- shadcn's Avatar shows the initial until the photo has loaded, and keeps it if the photo fails -->
<Avatar.Root class={sizeClass}>
	<Avatar.Image src={imageUrl ?? undefined} alt={name || 'รูปโปรไฟล์'} class={tone === 'rail' ? 'ring-1 ring-ink' : 'ring-1 ring-line'} />
	<Avatar.Fallback class={fallbackClass}>{initial}</Avatar.Fallback>
</Avatar.Root>
