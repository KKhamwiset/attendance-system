<script lang="ts">
	import { Toaster as Sonner, type ToasterProps } from 'svelte-sonner';

	// shadcn's Sonner: stacks the toasts top-right, pauses them while hovered, and lets a finger swipe one away.
	let { ...restProps }: ToasterProps = $props();
</script>

<Sonner position="top-right" expand={true} gap={10} offset={16} mobileOffset={16} containerAriaLabel="การแจ้งเตือน" {...restProps} />
