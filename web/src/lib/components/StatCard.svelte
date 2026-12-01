<script lang="ts">
	// One cell of a StatStrip. Tone colours only the small marker, never the figure.
	let {
		label,
		value,
		hint,
		tone = 'neutral'
	}: { label: string; value: string | number; hint?: string; tone?: 'neutral' | 'good' | 'warn' | 'bad' } = $props();

	const dot = { neutral: 'bg-slate-300', good: 'bg-emerald-500', warn: 'bg-mark-400', bad: 'bg-rose-500' };
</script>

<div class="bg-white px-5 py-4">
	<p class="flex items-center gap-2 text-[12px] text-slate-500"><span class="size-1.5 rounded-full {dot[tone]}"></span>{label}</p>
	<p class="figure mt-1 text-[28px] leading-none">{value}</p>
	{#if hint}<p class="mt-1.5 text-[12px] text-slate-400">{hint}</p>{/if}
</div>
