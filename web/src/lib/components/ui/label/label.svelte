<script lang="ts">
	import { Label as LabelPrimitive } from 'bits-ui';
	import { cn } from '#lib/utils/cn.js';

	// shadcn's Label, drawn with the house `.label` utility in layout.css.
	let { ref = $bindable(null), class: className, ...restProps }: LabelPrimitive.RootProps = $props();
</script>

<LabelPrimitive.Root bind:ref data-slot="label" class={cn('label', className)} {...restProps} />
