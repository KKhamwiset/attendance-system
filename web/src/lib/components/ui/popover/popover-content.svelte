<script lang="ts">
	import { Popover as PopoverPrimitive } from 'bits-ui';
	import { cn } from '#lib/utils/cn.js';
	import PopoverPortal from './popover-portal.svelte';

	// shadcn's Popover content, drawn as the house pop-up card (white, hairline border, soft shadow, `reveal` entrance).
	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 8,
		collisionPadding = 12,
		align = 'center',
		...restProps
	}: PopoverPrimitive.ContentProps = $props();
</script>

<PopoverPortal>
	<PopoverPrimitive.Content
		bind:ref
		data-slot="popover-content"
		{sideOffset}
		{collisionPadding}
		{align}
		class={cn('reveal z-50 w-72 max-w-[calc(100vw-24px)] rounded-xl border border-line bg-white p-4 shadow-pop outline-none', className)}
		{...restProps}
	/>
</PopoverPortal>
