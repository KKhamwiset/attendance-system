<script lang="ts">
	// A card of details that pops up beside its trigger: on mouse hover or keyboard focus, and on tap for touch screens
	// (bits-ui ignores touch hovers, so the click opens it; tapping outside closes it).
	import type { Snippet } from 'svelte';
	import * as HoverCardPrimitive from './hover-card/index.js';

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

<HoverCardPrimitive.Root bind:open openDelay={200} closeDelay={150}>
	<HoverCardPrimitive.Trigger>
		{#snippet child({ props })}
			<button {...props} type="button" class={triggerClass} aria-label={label} onclick={() => (open = true)}>{@render trigger()}</button>
		{/snippet}
	</HoverCardPrimitive.Trigger>
	<HoverCardPrimitive.Content class={width}>
		{@render children()}
	</HoverCardPrimitive.Content>
</HoverCardPrimitive.Root>
