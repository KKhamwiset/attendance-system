<script lang="ts">
	import type { ToastKind } from '#lib/types.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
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
</script>

<div class="pointer-events-none fixed right-4 bottom-4 z-[70] flex w-[min(390px,calc(100vw-2rem))] flex-col gap-2.5" aria-live="polite">
	{#each toastStore.toasts as toast (toast.id)}
		{@const tone = STYLE_BY_KIND[toast.kind]}
		<div
			role={toast.kind === 'error' ? 'alert' : 'status'}
			class="toast-card group pointer-events-auto relative overflow-hidden rounded-lg border border-line-strong/80 bg-white shadow-[0_12px_28px_-10px_rgba(20,20,20,0.18),0_2px_6px_-2px_rgba(20,20,20,0.08)]"
			onmouseenter={() => toastStore.pause(toast.id)}
			onmouseleave={() => toastStore.resume(toast.id)}
			onfocusin={() => toastStore.pause(toast.id)}
			onfocusout={() => toastStore.resume(toast.id)}
		>
			<div class="flex items-start gap-3 px-4 py-3.5">
				<span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full {tone.iconWrap}">
					{#if toast.kind === 'success'}
						<Check size={15} strokeWidth={2.5} />
					{:else if toast.kind === 'info'}
						<Info size={15} strokeWidth={2.2} />
					{:else if toast.kind === 'warning'}
						<TriangleAlert size={14} strokeWidth={2.3} />
					{:else}
						<Ban size={14} strokeWidth={2.3} />
					{/if}
				</span>

				<div class="min-w-0 flex-1 pt-0.5">
					<p class="text-[15px] leading-snug font-semibold text-ink">{toast.title}</p>
					{#if toast.description}
						<p class="mt-1 text-[14px] leading-relaxed whitespace-pre-line text-ink-soft">{toast.description}</p>
					{/if}
					{#if toast.action}
						{@const action = toast.action}
						<div class="mt-2.5 flex justify-end">
							<button
								class="rounded-md px-3 py-1 text-[13px] font-medium transition-colors {tone.actionButton}"
								onclick={() => {
									action.onClick();
									toastStore.dismiss(toast.id);
								}}
							>
								{action.label}
							</button>
						</div>
					{/if}
				</div>

				<button
					class="-mt-1 -mr-1.5 flex size-7 shrink-0 items-center justify-center rounded-md text-ink-faint transition-colors hover:bg-page hover:text-ink"
					onclick={() => toastStore.dismiss(toast.id)}
					aria-label="ปิดการแจ้งเตือน"
				>
					<X size={15} />
				</button>
			</div>

			<!-- Draining bottom progress bar (pauses while hovered or focused); errors stay until closed, so they have none -->
			{#if Number.isFinite(toast.duration)}
				<div class="h-[3.5px] w-full {tone.track}" aria-hidden="true">
					<div
						class="toast-progress h-full w-full origin-left group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] {tone.bar}"
						style="animation-duration: {toast.duration}ms"
					></div>
				</div>
			{/if}
		</div>
	{/each}
</div>
