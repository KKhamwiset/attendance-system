<script lang="ts">
	import { Avatar as AvatarPrimitive } from 'bits-ui';
	import { cn } from '#lib/utils/cn.js';

	// shadcn's Avatar: a round frame that shows the photo once it has loaded, else the fallback (sizes come from the caller).
	let { ref = $bindable(null), loadingStatus = $bindable('loading'), class: className, ...restProps }: AvatarPrimitive.RootProps = $props();
</script>

<AvatarPrimitive.Root bind:ref bind:loadingStatus data-slot="avatar" class={cn('relative flex shrink-0 rounded-full select-none', className)} {...restProps} />
