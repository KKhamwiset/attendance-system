<script lang="ts" module>
	import { cn, type WithElementRef } from '#lib/utils/cn.js';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

	// shadcn's Button, drawn with the house button utilities in layout.css (so its look stays in one place).
	const VARIANTS = {
		/** pink pill, black text */
		default: 'btn-primary',
		/** white pill with an ink edge */
		outline: 'btn-ghost',
		/** solid red, for the confirm button of a delete */
		destructive: 'btn-danger',
		/** white pill with a red edge: remove a photo or a logo */
		'outline-destructive': 'btn border border-absent-200 bg-white text-absent-ink hover:bg-absent-50',
		/** small table-row action with an icon and a label */
		row: 'btn-row',
		'row-destructive': 'btn-row-danger',
		/** round icon-only button (close) */
		ghost: 'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-page hover:text-ink-soft disabled:opacity-40'
	};

	export type ButtonVariant = keyof typeof VARIANTS;

	export function buttonVariants({ variant = 'default' }: { variant?: ButtonVariant } = {}) {
		return VARIANTS[variant];
	}

	export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
		WithElementRef<HTMLAnchorAttributes> & {
			variant?: ButtonVariant;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		disabled,
		children,
		...restProps
	}: ButtonProps = $props();
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		class={cn(buttonVariants({ variant }), className)}
		href={disabled ? undefined : href}
		aria-disabled={disabled}
		role={disabled ? 'link' : undefined}
		tabindex={disabled ? -1 : undefined}
		{...restProps}
	>
		{@render children?.()}
	</a>
{:else}
	<button bind:this={ref} data-slot="button" class={cn(buttonVariants({ variant }), className)} {type} {disabled} {...restProps}>
		{@render children?.()}
	</button>
{/if}
