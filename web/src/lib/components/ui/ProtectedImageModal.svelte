<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { LoaderCircle } from '@lucide/svelte';

	let {
		open = $bindable(false),
		title = 'รูปแนบ',
		subtitle = '',
		fetchBlob = null
	}: {
		open?: boolean;
		title?: string;
		subtitle?: string;
		fetchBlob?: ((signal: AbortSignal) => Promise<Blob>) | null;
	} = $props();

	let imageUrl = $state<string | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (!open || !fetchBlob) {
			return;
		}
		const loader = fetchBlob;
		const controller = new AbortController();
		let objectUrl: string | null = null;
		isLoading = true;
		errorMessage = '';
		imageUrl = null;

		loader(controller.signal)
			.then((blob) => {
				if (controller.signal.aborted) {
					return;
				}
				objectUrl = URL.createObjectURL(blob);
				imageUrl = objectUrl;
			})
			.catch((error: Error) => {
				if (!controller.signal.aborted) {
					errorMessage = error.message || 'โหลดรูปไม่สำเร็จ';
				}
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					isLoading = false;
				}
			});

		return () => {
			controller.abort();
			if (objectUrl) {
				URL.revokeObjectURL(objectUrl);
			}
		};
	});
</script>

<Modal bind:open {title} size="lg">
	{#if subtitle}
		<p class="mb-3 text-small text-ink-faint">{subtitle}</p>
	{/if}
	{#if isLoading}
		<div class="flex h-64 items-center justify-center gap-2 rounded-xl border border-line bg-page/60 text-body text-ink-faint">
			<LoaderCircle size={18} class="animate-spin" />กำลังโหลดรูป...
		</div>
	{:else if errorMessage}
		<Alert>{errorMessage}</Alert>
	{:else if imageUrl}
		<div class="overflow-hidden rounded-xl border border-line bg-page/60">
			<img src={imageUrl} alt={title} class="max-h-[70vh] w-full object-contain" />
		</div>
	{/if}
</Modal>
