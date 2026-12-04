<script lang="ts">
	import { ToggleGroup as ToggleGroupPrimitive } from 'bits-ui';

	// shadcn's Toggle Group, drawn with the house strip (`tab-strip`) by the caller; arrow keys move between the items.
	let { ref = $bindable(null), value = $bindable(), onValueChange, ...restProps }: ToggleGroupPrimitive.RootProps = $props();

	/** A choose-one strip always keeps a choice: pressing the chosen item again changes nothing. */
	function setValue(next: string | string[]) {
		if (next === '') {
			return;
		}
		value = next;
		onValueChange?.(next as never);
	}
</script>

<ToggleGroupPrimitive.Root
	bind:value={() => value as never, setValue as never}
	bind:ref
	data-slot="toggle-group"
	{...restProps}
/>
