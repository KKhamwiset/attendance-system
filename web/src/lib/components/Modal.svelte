<script lang="ts">
	import type { Snippet } from 'svelte';
	import { X } from '@lucide/svelte';

	let {
		open = $bindable(false),
		title,
		size = 'md',
		children,
		footer
	}: { open: boolean; title: string; size?: 'md' | 'lg'; children: Snippet; footer?: Snippet } = $props();
</script>

<svelte:window onkeydown={(event) => open && event.key === 'Escape' && (open = false)} />

{#if open}
	<div class="fixed inset-0 z-40 flex items-center justify-center p-4">
		<button class="absolute inset-0 bg-brand-900/35" aria-label="ปิด" onclick={() => (open = false)}></button>
		<div class="card relative z-10 w-full {size === 'lg' ? 'max-w-2xl' : 'max-w-lg'} shadow-2xl shadow-brand-900/20" role="dialog" aria-modal="true" aria-label={title}>
			<div class="flex items-center justify-between border-b border-line px-5 py-4">
				<h2 class="text-[17px] font-semibold">{title}</h2>
				<button class="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" onclick={() => (open = false)} aria-label="ปิด">
					<X size={18} />
				</button>
			</div>
			<div class="px-5 py-4">{@render children()}</div>
			{#if footer}
				<div class="flex justify-end gap-2 rounded-b-xl border-t border-line bg-page px-5 py-3">{@render footer()}</div>
			{/if}
		</div>
	</div>
{/if}
