<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';
	import { cn } from '#lib/utils/cn.js';

	// tab: the pink pill of a filter strip · chip: a bordered box that fills with the brand colour (several can be on)
	const VARIANTS = {
		tab: 'tab data-[state=on]:tab-active',
		chip: 'min-h-10 rounded-md border border-line px-3 py-1.5 text-body text-ink-soft hover:bg-page max-lg:min-h-11 data-[state=on]:border-brand-600 data-[state=on]:bg-brand-600 data-[state=on]:text-white'
	};

	let {
		ref = $bindable(null),
		variant = 'tab',
		class: className,
		...restProps
	}: ToggleGroupPrimitive.ItemProps & { variant?: keyof typeof VARIANTS } = $props();
</script>

<ToggleGroupPrimitive.Item bind:ref data-slot="toggle-group-item" class={cn(VARIANTS[variant], className)} {...restProps} />
