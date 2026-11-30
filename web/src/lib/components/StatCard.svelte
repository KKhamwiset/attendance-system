<script lang="ts">
	import type { Component } from 'svelte';
	let {
		label,
		value,
		hint,
		icon: Icon,
		tone = 'brand'
	}: { label: string; value: string | number; hint?: string; icon: Component<any>; tone?: 'brand' | 'emerald' | 'amber' | 'rose' } = $props();

	const tones = {
		brand: 'bg-brand-50 text-brand-600',
		emerald: 'bg-emerald-50 text-emerald-600',
		amber: 'bg-amber-50 text-amber-600',
		rose: 'bg-rose-50 text-rose-600'
	};
</script>

<div class="card flex items-start gap-4 p-5">
	<div class="flex size-10 shrink-0 items-center justify-center rounded-lg {tones[tone]}"><Icon size={20} /></div>
	<div class="min-w-0">
		<p class="text-sm text-slate-500">{label}</p>
		<p class="mt-0.5 text-2xl font-semibold text-slate-900 tabular-nums">{value}</p>
		{#if hint}<p class="mt-0.5 text-xs text-slate-400">{hint}</p>{/if}
	</div>
</div>
