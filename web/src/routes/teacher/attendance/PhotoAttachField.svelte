<script lang="ts">
	// The optional photo on the attendance form. Nothing is uploaded here: the page sends `file` / `removeSaved` when the teacher saves.
	import { Button } from '#lib/components/ui/button/index.js';
	import type { AttendanceSession } from '#lib/types.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import SessionPhotoModal from '#lib/components/report/SessionPhotoModal.svelte';
	import { Camera, LoaderCircle, Trash2 } from '@lucide/svelte';

	let {
		session,
		file = $bindable(null),
		removeSaved = $bindable(false),
		onchange,
		modalTitle,
		modalSubtitle
	}: {
		session: AttendanceSession | undefined;
		file?: File | null;
		removeSaved?: boolean;
		onchange: () => void;
		modalTitle: string;
		modalSubtitle: string;
	} = $props();

	let fileInput = $state<HTMLInputElement>();
	let isModalOpen = $state(false);
	let pendingUrl = $state<string | null>(null);
	let savedUrl = $state<string | null>(null);
	let isLoadingSaved = $state(false);

	// One object URL per chosen file, freed when the page clears or replaces it.
	$effect(() => {
		if (!file) {
			pendingUrl = null;
			return;
		}
		const url = URL.createObjectURL(file);
		pendingUrl = url;
		return () => URL.revokeObjectURL(url);
	});

	// The saved photo needs the sign-in token, so it comes as a blob; a new photo version refetches it.
	$effect(() => {
		const sessionId = session?.hasPhoto && !removeSaved && !file ? session.id : null;
		if (!sessionId) {
			savedUrl = null;
			isLoadingSaved = false;
			return;
		}
		void attendanceStore.photoVersions[sessionId];

		const controller = new AbortController();
		let objectUrl: string | null = null;
		isLoadingSaved = true;
		attendanceStore
			.fetchPhotoBlob(sessionId, controller.signal)
			.then((blob) => {
				if (!controller.signal.aborted) {
					objectUrl = URL.createObjectURL(blob);
					savedUrl = objectUrl;
				}
			})
			.catch(() => {
				if (!controller.signal.aborted) {
					savedUrl = null;
				}
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					isLoadingSaved = false;
				}
			});
		return () => {
			controller.abort();
			if (objectUrl) {
				URL.revokeObjectURL(objectUrl);
			}
		};
	});

	const hasPhoto = $derived(Boolean(file) || (Boolean(session?.hasPhoto) && !removeSaved));
	const previewUrl = $derived(pendingUrl ?? savedUrl);

	function pickFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const picked = input.files?.[0];
		// cleared so picking the same file again still fires change
		input.value = '';
		if (!picked) {
			return;
		}
		file = picked;
		removeSaved = false;
		onchange();
	}

	function removePhoto() {
		if (file) {
			file = null;
			return;
		}
		if (session?.hasPhoto) {
			removeSaved = true;
			onchange();
		}
	}
</script>

<div>
	<p class="label">รูปประกอบการเช็คชื่อ <span class="font-normal text-ink-faint">(ไม่บังคับ · เห็นได้เฉพาะครูและผู้ดูแล)</span></p>
	<input bind:this={fileInput} type="file" accept="image/*" class="hidden" onchange={pickFile} />
	{#if hasPhoto}
		<div class="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-page/50 p-3">
			<button
				type="button"
				onclick={() => (isModalOpen = true)}
				class="relative flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white"
				title="กดเพื่อดูรูปเต็ม"
				aria-label="ดูรูปประกอบการเช็คชื่อแบบเต็ม"
			>
				{#if previewUrl}
					<img src={previewUrl} alt="รูปประกอบการเช็คชื่อ" class="size-full object-cover" />
				{:else if isLoadingSaved}
					<LoaderCircle size={18} class="animate-spin text-ink-faint" />
				{:else}
					<Camera size={20} class="text-ink-faint" />
				{/if}
			</button>
			<div class="min-w-0 flex-1 space-y-2">
				<p class="text-small font-medium text-ink">
					{#if file}
						เลือกรูปใหม่แล้ว — จะอัปโหลดตอนกดบันทึก
					{:else}
						แนบรูปไว้แล้ว (กดที่รูปเพื่อขยาย)
					{/if}
				</p>
				<div class="flex flex-wrap gap-2">
					<Button variant="row" onclick={() => fileInput?.click()}><Camera size={14} />เปลี่ยนรูป</Button>
					<Button variant="row-destructive" onclick={removePhoto}><Trash2 size={14} />ลบรูป</Button>
				</div>
			</div>
		</div>
	{:else}
		<div class="flex flex-wrap items-center gap-3">
			<Button variant="outline" onclick={() => fileInput?.click()}><Camera size={16} />ถ่ายรูป / แนบรูปห้องเรียน</Button>
			{#if removeSaved}
				<span class="text-small text-ink-faint">จะลบรูปเดิมตอนกดบันทึก</span>
			{/if}
		</div>
	{/if}
</div>

<!-- reuses the thumbnail already loaded instead of downloading the photo a second time -->
<SessionPhotoModal
	bind:open={isModalOpen}
	sessionId={previewUrl ? null : (session?.id ?? null)}
	localUrl={previewUrl}
	title={modalTitle}
	subtitle={modalSubtitle}
/>
