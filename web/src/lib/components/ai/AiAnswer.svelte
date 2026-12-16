<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { Copy, LoaderCircle, Sparkles } from '@lucide/svelte';

	let { text, loading = false, label = 'คำตอบจาก AI' }: { text: string; loading?: boolean; label?: string } = $props();

	async function copyText() {
		try {
			await navigator.clipboard.writeText(text);
			toastStore.show('คัดลอกแล้ว');
		} catch {
			toastStore.show('คัดลอกไม่ได้ ลองเลือกข้อความแล้วคัดลอกเอง', 'error');
		}
	}
</script>

{#if loading || text}
	<div class="mt-4 rounded-xl border border-line bg-page p-4">
		<div class="mb-2 flex items-center justify-between gap-2">
			<span class="inline-flex items-center gap-1.5 text-small font-medium text-ink-faint">
				<Sparkles size={14} />{label}
				<span class="font-normal">· ร่างจาก AI โปรดตรวจทานก่อนใช้</span>
			</span>
			{#if text && !loading}
				<Button variant="row" onclick={copyText}><Copy size={13} />คัดลอก</Button>
			{/if}
		</div>
		{#if loading}
			<p class="flex items-center gap-2 text-body text-ink-faint"><LoaderCircle size={15} class="animate-spin" />AI กำลังคิด อาจใช้เวลาสักครู่...</p>
		{:else}
			<p class="text-body leading-relaxed whitespace-pre-wrap">{text}</p>
		{/if}
	</div>
{/if}
