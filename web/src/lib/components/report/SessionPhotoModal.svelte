<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { LoaderCircle } from '@lucide/svelte';

	let {
		open = $bindable(false),
		sessionId = null,
		localUrl = null,
		title = 'รูปประกอบการเช็คชื่อ',
		subtitle = ''
	}: {
		open?: boolean;
		sessionId?: string | null;
		localUrl?: string | null;
		title?: string;
		subtitle?: string;
	} = $props();

	let fetchedUrl = $state<string | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (!open) {
			return;
		}
		if (localUrl) {
			fetchedUrl = null;
			isLoading = false;
			errorMessage = '';
			return;
		}
		if (!sessionId) {
			return;
		}
		const targetId = sessionId;
		// Track photo version so replaced photos reload immediately.
		const _version = attendanceStore.photoVersions[targetId] ?? 0;
		void _version;

		const controller = new AbortController();
		let objectUrl: string | null = null;
		isLoading = true;
		errorMessage = '';
		fetchedUrl = null;

		attendanceStore
			.fetchPhotoBlob(targetId, controller.signal)
			.then((blob) => {
				if (controller.signal.aborted) {
					return;
				}
				objectUrl = URL.createObjectURL(blob);
				fetchedUrl = objectUrl;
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

	const displayUrl = $derived(localUrl || fetchedUrl);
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
	{:else if displayUrl}
		<div class="overflow-hidden rounded-xl border border-line bg-page/60">
			<img src={displayUrl} alt={title} class="max-h-[70vh] w-full object-contain" />
		</div>
	{/if}
</Modal>
