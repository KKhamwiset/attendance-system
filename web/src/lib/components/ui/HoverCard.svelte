<script lang="ts">
	// A card of details that pops up beside its trigger: on mouse hover or keyboard focus, and on tap for touch screens
	// (bits-ui ignores touch hovers, so the click opens it; tapping outside closes it).
	import type { Snippet } from 'svelte';
	import { LinkPreview } from 'bits-ui';

	let {
		trigger,
		children,
		label,
		class: triggerClass = '',
		width = 'w-72'
	}: {
		/** What sits in the page (the chip, the cell); rendered inside a button. */
		trigger: Snippet;
		/** The card body; only rendered while the card is open, so it can load its own data. */
		children: Snippet;
		label?: string;
		class?: string;
		width?: string;
	} = $props();

	let open = $state(false);
</script>

<LinkPreview.Root bind:open openDelay={200} closeDelay={150}>
	<LinkPreview.Trigger>
		{#snippet child({ props })}
			<button {...props} type="button" class={triggerClass} aria-label={label} onclick={() => (open = true)}>{@render trigger()}</button>
		{/snippet}
	</LinkPreview.Trigger>
	<LinkPreview.Portal>
		<LinkPreview.Content
			side="bottom"
			sideOffset={8}
			collisionPadding={12}
			class="reveal z-50 {width} max-h-(--bits-link-preview-content-available-height) max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-xl border border-ink bg-white p-4 text-left shadow-pop outline-none"
		>
			{@render children()}
		</LinkPreview.Content>
	</LinkPreview.Portal>
</LinkPreview.Root>
