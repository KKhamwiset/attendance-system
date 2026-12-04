<script lang="ts">
	// One toast, drawn inside shadcn's Sonner (which times it, stacks it and closes it): toastStore.show() sends it.
	import type { ToastAction, ToastKind } from '#lib/types.js';
	import { Ban, Check, Info, TriangleAlert, X } from '@lucide/svelte';

	const STYLE_BY_KIND: Record<
		ToastKind,
		{
			iconWrap: string;
			track: string;
			bar: string;
			actionButton: string;
		}
	> = {
		success: {
			iconWrap: 'bg-present-50 text-present-ink',
			track: 'bg-present-50',
			bar: 'bg-present',
			actionButton: 'border border-present/50 text-present-ink hover:bg-present-50'
		},
		info: {
			iconWrap: 'bg-leave-50 text-leave-ink',
			track: 'bg-leave-50',
			bar: 'bg-leave',
			actionButton: 'border border-leave/50 text-leave-ink hover:bg-leave-50'
		},
		warning: {
			iconWrap: 'bg-late-50 text-late-ink',
			track: 'bg-late-50',
			bar: 'bg-late',
			actionButton: 'border border-late/55 text-late-ink hover:bg-late-50'
		},
		error: {
			iconWrap: 'bg-absent text-white',
			track: 'bg-absent-50',
			bar: 'bg-absent',
			actionButton: 'bg-absent-ink text-white hover:bg-absent-ink/90'
		}
	};

	// closeToast comes from Sonner, not from the caller
	let {
		title,
		description,
		kind,
		action,
		duration,
		closeToast
	}: { title: string; description?: string; kind: ToastKind; action?: ToastAction; duration: number; closeToast?: () => void } = $props();

	const tone = $derived(STYLE_BY_KIND[kind]);
</script>

<div
	role={kind === 'error' ? 'alert' : 'status'}
	class="relative overflow-hidden rounded-lg border border-line-strong/80 bg-white shadow-toast"
>
	<div class="flex items-start gap-3 px-4 py-3.5">
		<span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full {tone.iconWrap}">
			{#if kind === 'success'}
				<Check size={15} strokeWidth={2.5} />
			{:else if kind === 'info'}
				<Info size={15} strokeWidth={2.2} />
			{:else if kind === 'warning'}
				<TriangleAlert size={14} strokeWidth={2.3} />
			{:else}
				<Ban size={14} strokeWidth={2.3} />
			{/if}
		</span>

		<div class="min-w-0 flex-1 pt-0.5">
			<p class="text-body leading-snug font-semibold text-ink">{title}</p>
			{#if description}
				<p class="mt-1 text-small leading-relaxed whitespace-pre-line text-ink-soft">{description}</p>
			{/if}
			{#if action}
				{@const toastAction = action}
				<div class="mt-2.5 flex justify-end">
					<button
						class="inline-flex min-h-10 items-center rounded-full px-4 text-small font-medium transition-colors {tone.actionButton}"
						onclick={() => {
							toastAction.onClick();
							closeToast?.();
						}}
					>
						{toastAction.label}
					</button>
				</div>
			{/if}
		</div>

		<button
			class="-mt-2.5 -mr-2.5 -mb-2 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors hover:bg-page hover:text-ink"
			onclick={() => closeToast?.()}
			aria-label="ปิดการแจ้งเตือน"
		>
			<X size={15} />
		</button>
	</div>

	<!-- Draining bottom progress bar (paused, like the timer, while the toasts are hovered); errors stay until closed, so they have none -->
	{#if Number.isFinite(duration)}
		<div class="h-[3.5px] w-full {tone.track}" aria-hidden="true">
			<div
				class="toast-progress h-full w-full origin-left in-[[data-sonner-toaster]:hover]:[animation-play-state:paused] {tone.bar}"
				style="animation-duration: {duration}ms"
			></div>
		</div>
	{/if}
</div>
