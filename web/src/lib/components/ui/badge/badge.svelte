<script lang="ts" module>
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLAnchorAttributes } from 'svelte/elements';

	// shadcn's Badge, drawn with the house utilities in layout.css: a chip, a red chip, or a small count.
	const VARIANTS = {
		default: 'chip',
		destructive: 'chip-danger',
		count: 'count'
	};
	export type BadgeVariant = keyof typeof VARIANTS;
	export function badgeVariants({ variant = 'default' }: { variant?: BadgeVariant } = {}) {
		return VARIANTS[variant];
	}
</script>

<script lang="ts">
	let {
		ref = $bindable(null),
		href,
		class: className,
		variant = 'default',
		children,
		...restProps
	}: WithElementRef<HTMLAnchorAttributes> & { variant?: BadgeVariant } = $props();
</script>

<svelte:element this={href ? 'a' : 'span'} bind:this={ref} data-slot="badge" {href} class={cn(badgeVariants({ variant }), className)} {...restProps}>
	{@render children?.()}
</svelte:element>
