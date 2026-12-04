<script lang="ts">
	import type { Snippet } from 'svelte';
	import { X } from '@lucide/svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';

	// The app's dialog, drawn with shadcn's Dialog (bits-ui does the focus trap, Esc, scroll lock and focus return).
	let {
		open = $bindable(false),
		title,
		size = 'md',
		children,
		footer
	}: { open: boolean; title: string; size?: 'md' | 'lg'; children: Snippet; footer?: Snippet } = $props();

	// while a save runs the dialog stays open: Esc, a click outside and the close button do nothing
	const closeBehavior = $derived(toastStore.isBusy ? 'ignore' : 'close');

	const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
	let contentElement = $state<HTMLElement | null>(null);

	/** Open on the first field (else the first button that is not the close button), not on the close button above it. */
	function focusFirstField(event: Event) {
		event.preventDefault();
		const focusable = Array.from(contentElement?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
		const firstField = focusable.find((element) => element.matches('input, select, textarea'));
		(firstField ?? focusable.find((element) => !element.dataset.modalClose) ?? contentElement)?.focus();
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		bind:ref={contentElement}
		showCloseButton={false}
		escapeKeydownBehavior={closeBehavior}
		interactOutsideBehavior={closeBehavior}
		onOpenAutoFocus={focusFirstField}
		class="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 rounded-lg border border-ink bg-white p-0 text-body text-ink shadow-2xl ring-0 shadow-brand-900/20 {size ===
		'lg'
			? 'sm:max-w-2xl'
			: 'sm:max-w-lg'}"
	>
		<Dialog.Header class="shrink-0 flex-row items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
			<Dialog.Title class="text-title leading-normal font-semibold">{title}</Dialog.Title>
			<Dialog.Close
				class="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-page hover:text-ink-soft disabled:opacity-40"
				disabled={toastStore.isBusy}
				aria-label="ปิด"
				data-modal-close="true"
			>
				<X size={18} />
			</Dialog.Close>
		</Dialog.Header>
		<!-- a form taller than the screen scrolls here, keeping the title and the save button in view -->
		<div class="min-h-0 overflow-y-auto px-5 py-4">{@render children()}</div>
		{#if footer}
			<div class="flex shrink-0 justify-end gap-2 rounded-b-[7px] border-t border-line bg-page px-5 py-3">{@render footer()}</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>
