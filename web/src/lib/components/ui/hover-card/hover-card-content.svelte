<script lang="ts">
	import { LinkPreview as HoverCardPrimitive } from 'bits-ui';
	import { cn } from '#lib/utils/cn.js';
	import HoverCardPortal from './hover-card-portal.svelte';

	// shadcn's Hover Card content, drawn as the house pop-up card; a tall card scrolls inside the space left on screen.
	let {
		ref = $bindable(null),
		class: className,
		side = 'bottom',
		sideOffset = 8,
		collisionPadding = 12,
		align = 'center',
		...restProps
	}: HoverCardPrimitive.ContentProps = $props();
</script>

<HoverCardPortal>
	<HoverCardPrimitive.Content
		bind:ref
		data-slot="hover-card-content"
		{side}
		{sideOffset}
		{collisionPadding}
		{align}
		class={cn(
			'reveal z-50 max-h-(--bits-link-preview-content-available-height) w-72 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-xl border border-ink bg-white p-4 text-left shadow-pop outline-none',
			className
		)}
		{...restProps}
	/>
</HoverCardPortal>
