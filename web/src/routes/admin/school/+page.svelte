<script lang="ts">
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import SchoolBrand from '#lib/components/ui/SchoolBrand.svelte';
	import { School, Upload, Trash2, LoaderCircle, Save, Image as ImageIcon, ExternalLink } from '@lucide/svelte';


	// ----- school name -----
	let schoolName = $state(schoolStore.info.name);
	let isSavingName = $state(false);
	let nameError = $state('');

	const isNameChanged = $derived(schoolName.trim() !== schoolStore.info.name);

	async function saveSchoolName(event: SubmitEvent) {
		event.preventDefault();
		nameError = '';
		const trimmed = schoolName.trim();
		if (!trimmed) {
			nameError = 'กรุณากรอกชื่อโรงเรียน';
			return;
		}
		if (isSavingName) {
			return;
		}
		isSavingName = true;
		try {
			const ok = await toastStore.runAction(() => schoolStore.updateName(trimmed), 'บันทึกชื่อโรงเรียนแล้ว');
			if (ok) {
				schoolName = schoolStore.info.name;
			}
		} finally {
			isSavingName = false;
		}
	}

	// ----- school logo and landing background -----
	type SchoolImage = 'logo' | 'background';
	const IMAGE_LABEL: Record<SchoolImage, string> = { logo: 'โลโก้โรงเรียน', background: 'พื้นหลังหน้าแรก' };
	let fileInput = $state<HTMLInputElement>();
	let backgroundInput = $state<HTMLInputElement>();
	let uploading = $state<SchoolImage | null>(null);
	let isDragging = $state(false);
	/** Which image the remove dialog is asking about. */
	let removing = $state<SchoolImage | null>(null);
	let isRemoveModalOpen = $state(false);
	let isRemovingImage = $state(false);
	const isUploadingLogo = $derived(uploading === 'logo');

	async function processImage(kind: SchoolImage, file: File | undefined, input?: HTMLInputElement) {
		if (!file || uploading) {
			return;
		}
		uploading = kind;
		try {
			await toastStore.runAction(() => schoolStore.uploadImage(kind, file), `อัปโหลด${IMAGE_LABEL[kind]}แล้ว`);
		} finally {
			uploading = null;
			if (input) {
				input.value = '';
			}
		}
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		isDragging = false;
		void processImage('logo', event.dataTransfer?.files?.[0]);
	}

	function askRemove(kind: SchoolImage) {
		removing = kind;
		isRemoveModalOpen = true;
	}

	async function confirmRemoveImage() {
		if (isRemovingImage || !removing) {
			return;
		}
		const kind = removing;
		isRemovingImage = true;
		try {
			if (await toastStore.runAction(() => schoolStore.removeImage(kind), `ลบ${IMAGE_LABEL[kind]}แล้ว`)) {
				isRemoveModalOpen = false;
			}
		} finally {
			isRemovingImage = false;
		}
	}
</script>

<svelte:head><title>ข้อมูลโรงเรียน · ผู้ดูแลระบบ</title></svelte:head>

<PageHeader title="ข้อมูลโรงเรียน" subtitle="ตั้งชื่อโรงเรียน โลโก้ และรูปพื้นหลังหน้าแรก" />

<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
	<div class="space-y-6">
		<!-- School Name -->
		<section class="card p-6">
			<h2 class="text-[20px] font-semibold">ชื่อโรงเรียน</h2>
			<p class="mt-1 text-[14px] text-ink-faint">ชื่อที่แสดงคู่กับระบบเช็คชื่อในหน้าเว็บทุกหน้า</p>

			<form class="mt-5 space-y-4" onsubmit={saveSchoolName}>
				<div>
					<label class="label" for="school-name">ชื่อโรงเรียน</label>
					<input
						id="school-name"
						class="input"
						type="text"
						maxlength={200}
						placeholder="เช่น โรงเรียนตัวอย่างวิทยา"
						required
						bind:value={schoolName}
					/>
				</div>
				{#if nameError}
					<p class="rounded-lg bg-absent-50 px-3 py-2 text-[14px] text-absent-ink" role="alert">{nameError}</p>
				{/if}
				<div class="flex items-center gap-3">
					<button class="btn-primary" type="submit" disabled={isSavingName || !isNameChanged || !schoolName.trim()}>
						{#if isSavingName}<LoaderCircle size={16} class="animate-spin" />{:else}<Save size={16} />{/if}
						บันทึกชื่อโรงเรียน
					</button>
					{#if isNameChanged}
						<button type="button" class="btn-ghost" onclick={() => ((schoolName = schoolStore.info.name), (nameError = ''))}>คืนค่าเดิม</button>
					{/if}
				</div>
			</form>
		</section>

		<!-- School Logo -->
		<section class="card p-6">
			<h2 class="text-[20px] font-semibold">โลโก้โรงเรียน</h2>
			<p class="mt-1 text-[14px] text-ink-faint">แนะนำรูปสี่เหลี่ยมจัตุรัส พื้นหลังโปร่งใส (PNG / WebP) หรือ JPG ไม่เกิน 15 MB — ระบบย่อให้เอง</p>

			<div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
				<div class="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-page p-2">
					{#if schoolStore.logoUrl}
						<img src={schoolStore.logoUrl} alt={schoolStore.info.name} class="size-full object-contain" />
					{:else}
						<span class="flex size-14 items-center justify-center rounded-xl bg-mark-400 text-ink">
							<School size={28} />
						</span>
					{/if}
				</div>

				<div class="min-w-0 flex-1 space-y-3">
					<input
						bind:this={fileInput}
						type="file"
						accept="image/*"
						class="hidden"
						onchange={(event) => processImage('logo', event.currentTarget.files?.[0], event.currentTarget)}
					/>
					<div
						role="button"
						tabindex="0"
						aria-label="เลือกหรือลากไฟล์โลโก้โรงเรียนมาวาง"
						class="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors {isDragging
							? 'border-brand-500 bg-brand-50/70'
							: 'border-line-strong bg-page/50 hover:border-brand-500 hover:bg-page'}"
						onclick={() => fileInput?.click()}
						onkeydown={(event) => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								fileInput?.click();
							}
						}}
						ondragover={(event) => {
							event.preventDefault();
							isDragging = true;
						}}
						ondragleave={() => (isDragging = false)}
						ondrop={handleDrop}
					>
						{#if isUploadingLogo}
							<LoaderCircle size={22} class="animate-spin text-brand-600" />
							<p class="mt-2 text-[14px] font-medium text-ink">กำลังอัปโหลดโลโก้...</p>
						{:else}
							<ImageIcon size={22} class="text-ink-faint" />
							<p class="mt-2 text-[14px] font-medium text-ink">คลิกเพื่อเลือกรูป หรือลากไฟล์มาวางที่นี่</p>
							<p class="mt-0.5 text-[13px] text-ink-faint">PNG, JPG, WebP · สูงสุด 15 MB</p>
						{/if}
					</div>

					<div class="flex flex-wrap items-center gap-2">
						<button type="button" class="btn-ghost" disabled={!!uploading} onclick={() => fileInput?.click()}>
							<Upload size={16} />{schoolStore.info.hasLogo ? 'เปลี่ยนโลโก้' : 'อัปโหลดโลโก้'}
						</button>
						{#if schoolStore.info.hasLogo}
							<button
								type="button"
								class="btn border border-absent-200 bg-white text-absent-ink hover:bg-absent-50"
								disabled={!!uploading}
								onclick={() => askRemove('logo')}
							>
								<Trash2 size={16} />ลบโลโก้
							</button>
						{/if}
					</div>
				</div>
			</div>
		</section>

		<!-- Landing background -->
		<section class="card p-6" id="background">
			<h2 class="text-[20px] font-semibold">พื้นหลังหน้าแรก</h2>
			<p class="mt-1 text-[14px] text-ink-faint">รูปเต็มจอหลังกล่อง "ระบบเช็คชื่อ" และ "ค้นหาและรายงาน" — ภาพแนวนอน เช่น ภาพมุมสูงของโรงเรียน ไม่เกิน 15 MB ระบบย่อให้เอง</p>

			<div class="relative mt-5 aspect-video overflow-hidden rounded-xl border border-line bg-page">
				{#if schoolStore.backgroundUrl}
					<img src={schoolStore.backgroundUrl} alt="พื้นหลังหน้าแรกปัจจุบัน" class="size-full object-cover" />
				{:else}
					<div class="flex size-full flex-col items-center justify-center gap-2 text-center text-ink-faint">
						<ImageIcon size={24} />
						<p class="text-[14px]">ยังไม่มีรูป — หน้าแรกใช้ภาพวาดเริ่มต้น</p>
					</div>
				{/if}
				{#if uploading === 'background'}
					<div class="absolute inset-0 flex items-center justify-center gap-2 bg-white/70 text-[14px] font-medium">
						<LoaderCircle size={18} class="animate-spin" />กำลังอัปโหลด...
					</div>
				{/if}
			</div>

			<input
				bind:this={backgroundInput}
				type="file"
				accept="image/*"
				class="hidden"
				onchange={(event) => processImage('background', event.currentTarget.files?.[0], event.currentTarget)}
			/>
			<div class="mt-4 flex flex-wrap items-center gap-2">
				<button type="button" class="btn-ghost" disabled={!!uploading} onclick={() => backgroundInput?.click()}>
					<Upload size={16} />{schoolStore.info.hasBackground ? 'เปลี่ยนพื้นหลัง' : 'อัปโหลดพื้นหลัง'}
				</button>
				{#if schoolStore.info.hasBackground}
					<a href="/" target="_blank" rel="noopener" class="btn-ghost"><ExternalLink size={16} />ดูหน้าแรก</a>
					<button
						type="button"
						class="btn border border-absent-200 bg-white text-absent-ink hover:bg-absent-50"
						disabled={!!uploading}
						onclick={() => askRemove('background')}
					>
						<Trash2 size={16} />ลบพื้นหลัง
					</button>
				{/if}
			</div>
		</section>
	</div>

	<!-- Live Preview -->
	<aside class="space-y-4">
		<section class="card p-6">
			<h2 class="text-[18px] font-semibold">ตัวอย่างการแสดงผล</h2>
			<p class="mt-1 text-[14px] text-ink-faint">แสดงผลทันทีบนแถบด้านข้างและแถบด้านบน</p>

			<div class="mt-5 space-y-4">
				<div>
					<p class="field-label mb-2">แถบเมนูด้านข้าง (ครู / ผู้ดูแล)</p>
					<div class="flex items-center gap-3 rounded-xl bg-rail px-4 py-3.5">
						<SchoolBrand variant="dark" />
					</div>
				</div>

				<div>
					<p class="field-label mb-2">แถบด้านบน (หน้าสาธารณะ / หน้าเข้าสู่ระบบ)</p>
					<div class="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3.5">
						<SchoolBrand variant="light" />
					</div>
				</div>
			</div>
		</section>
	</aside>
</div>

<Modal bind:open={isRemoveModalOpen} title={removing ? `ลบ${IMAGE_LABEL[removing]}` : ''}>
	<p class="text-[15px] text-ink-soft">
		{removing === 'background'
			? 'ต้องการลบรูปพื้นหลังใช่หรือไม่? หน้าแรกจะกลับไปใช้ภาพวาดเริ่มต้น'
			: 'ต้องการลบโลโก้โรงเรียนใช่หรือไม่? ระบบจะกลับไปแสดงไอคอนเริ่มต้นแทน'}
	</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isRemoveModalOpen = false)} disabled={isRemovingImage}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmRemoveImage} disabled={isRemovingImage}>
			{#if isRemovingImage}<LoaderCircle size={15} class="animate-spin" />{/if}ลบ{removing === 'background' ? 'พื้นหลัง' : 'โลโก้'}
		</button>
	{/snippet}
</Modal>
