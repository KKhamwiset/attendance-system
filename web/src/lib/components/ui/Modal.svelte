<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { X } from '@lucide/svelte';
	import { toastStore } from '#lib/stores/toast.svelte.js';

	let {
		open = $bindable(false),
		title,
		size = 'md',
		children,
		footer
	}: { open: boolean; title: string; size?: 'md' | 'lg'; children: Snippet; footer?: Snippet } = $props();

	const titleId = `modal-title-${Math.random().toString(36).slice(2, 9)}`;
	const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
	let dialogElement = $state<HTMLDivElement | null>(null);

	function closeIfIdle() {
		if (!toastStore.isBusy) {
			open = false;
		}
	}

	function getFocusable(): HTMLElement[] {
		if (!dialogElement) {
			return [];
		}
		return Array.from(dialogElement.querySelectorAll<HTMLElement>(FOCUSABLE));
	}

	// Focus moves into the dialog when it opens (its first field, else its first button) and back to whatever opened it when it closes.
	$effect(() => {
		if (!open) {
			return;
		}
		const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		tick().then(() => {
			const focusable = getFocusable();
			const firstField = focusable.find((element) => element.matches('input, select, textarea'));
			(firstField ?? focusable.find((element) => !element.dataset.modalClose) ?? dialogElement)?.focus();
		});
		return () => {
			if (opener && document.contains(opener)) {
				opener.focus();
			}
		};
	});

	/** Keep Tab inside the dialog while it is open. */
	function trapFocus(event: KeyboardEvent) {
		if (event.key !== 'Tab') {
			return;
		}
		const focusable = getFocusable();
		if (!focusable.length) {
			event.preventDefault();
			return;
		}
		const first = focusable[0]!;
		const last = focusable[focusable.length - 1]!;
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (open && event.key === 'Escape') {
			closeIfIdle();
		}
	}}
/>

{#if open}
	<div class="fixed inset-0 z-40 flex items-center justify-center p-4">
		<button class="absolute inset-0 bg-brand-900/35" aria-label="ปิด" tabindex="-1" onclick={closeIfIdle}></button>
		<div
			bind:this={dialogElement}
			class="card relative z-10 flex max-h-full w-full flex-col {size === 'lg' ? 'max-w-2xl' : 'max-w-lg'} shadow-2xl shadow-brand-900/20"
			role="dialog"
			aria-modal="true"
			aria-labelledby={titleId}
			tabindex="-1"
			onkeydown={trapFocus}
		>
			<div class="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pr-2 pl-5">
				<h2 id={titleId} class="text-title font-semibold">{title}</h2>
				<button
					class="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-page hover:text-ink-soft disabled:opacity-40"
					onclick={closeIfIdle}
					disabled={toastStore.isBusy}
					aria-label="ปิด"
					data-modal-close="true"
				>
					<X size={18} />
				</button>
			</div>
			<!-- a form taller than the screen scrolls here, keeping the title and the save button in view -->
			<div class="min-h-0 overflow-y-auto px-5 py-4">{@render children()}</div>
			{#if footer}
				<div class="flex shrink-0 justify-end gap-2 rounded-b-[7px] border-t border-line bg-page px-5 py-3">{@render footer()}</div>
			{/if}
		</div>
	</div>
{/if}
