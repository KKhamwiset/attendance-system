<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import SchoolBrand from '#lib/components/SchoolBrand.svelte';
	import { School, Upload, Trash2, LoaderCircle, Save, Image as ImageIcon } from '@lucide/svelte';

	const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024;
	const ALLOWED_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

	// ----- school name -----
	let schoolName = $state(app.school.name);
	let isSavingName = $state(false);
	let nameError = $state('');

	const isNameChanged = $derived(schoolName.trim() !== app.school.name);

	async function saveSchoolName(event: SubmitEvent) {
		event.preventDefault();
		nameError = '';
		const trimmed = schoolName.trim();
		if (!trimmed) {
			nameError = 'กรุณากรอกชื่อโรงเรียน';
			return;
		}
		if (isSavingName) return;
		isSavingName = true;
		try {
			const ok = await app.runAction(() => app.updateSchoolName(trimmed), 'บันทึกชื่อโรงเรียนแล้ว');
			if (ok) schoolName = app.school.name;
		} finally {
			isSavingName = false;
		}
	}

	// ----- school logo -----
	let fileInput = $state<HTMLInputElement>();
	let isUploadingLogo = $state(false);
	let isDragging = $state(false);
	let logoError = $state('');
	let isRemoveModalOpen = $state(false);
	let isRemovingLogo = $state(false);

	async function processLogoFile(file: File | undefined) {
		if (!file || isUploadingLogo) return;
		logoError = '';
		if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
			logoError = 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP';
			return;
		}
		if (file.size > MAX_LOGO_SIZE_BYTES) {
			logoError = 'ขนาดไฟล์ต้องไม่เกิน 2 MB';
			return;
		}
		isUploadingLogo = true;
		try {
			await app.runAction(() => app.uploadSchoolLogo(file), 'อัปโหลดโลโก้โรงเรียนแล้ว');
		} finally {
			isUploadingLogo = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function handleFileSelect(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void processLogoFile(input.files?.[0]);
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		isDragging = false;
		void processLogoFile(event.dataTransfer?.files?.[0]);
	}

	async function confirmRemoveLogo() {
		if (isRemovingLogo) return;
		isRemovingLogo = true;
		try {
			if (await app.runAction(() => app.removeSchoolLogo(), 'ลบโลโก้โรงเรียนแล้ว')) {
				isRemoveModalOpen = false;
			}
		} finally {
			isRemovingLogo = false;
		}
	}
</script>

<svelte:head><title>ข้อมูลโรงเรียน · ผู้ดูแลระบบ</title></svelte:head>

<PageHeader title="ข้อมูลโรงเรียน" subtitle="ตั้งชื่อโรงเรียนและโลโก้ที่จะแสดงบนแถบเมนู หน้าเข้าสู่ระบบ และไอคอนแท็บเบราว์เซอร์" />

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
					<p class="rounded-lg bg-red-50 px-3 py-2 text-[14px] text-red-700" role="alert">{nameError}</p>
				{/if}
				<div class="flex items-center gap-3">
					<button class="btn-primary" type="submit" disabled={isSavingName || !isNameChanged || !schoolName.trim()}>
						{#if isSavingName}<LoaderCircle size={16} class="animate-spin" />{:else}<Save size={16} />{/if}
						บันทึกชื่อโรงเรียน
					</button>
					{#if isNameChanged}
						<button type="button" class="btn-ghost" onclick={() => ((schoolName = app.school.name), (nameError = ''))}>คืนค่าเดิม</button>
					{/if}
				</div>
			</form>
		</section>

		<!-- School Logo -->
		<section class="card p-6">
			<h2 class="text-[20px] font-semibold">โลโก้โรงเรียน</h2>
			<p class="mt-1 text-[14px] text-ink-faint">แนะนำรูปสี่เหลี่ยมจัตุรัส พื้นหลังโปร่งใส (PNG / WebP) หรือ JPG ขนาดไม่เกิน 2 MB</p>

			<div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
				<div class="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-line bg-page p-2">
					{#if app.schoolLogoUrl}
						<img src={app.schoolLogoUrl} alt={app.school.name} class="size-full object-contain" />
					{:else}
						<span class="flex size-14 items-center justify-center rounded-xl bg-rail text-mark-400">
							<School size={28} />
						</span>
					{/if}
				</div>

				<div class="min-w-0 flex-1 space-y-3">
					<input
						bind:this={fileInput}
						type="file"
						accept="image/png,image/jpeg,image/webp"
						class="hidden"
						onchange={handleFileSelect}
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
							<p class="mt-0.5 text-[13px] text-ink-faint">PNG, JPG, WebP · สูงสุด 2 MB</p>
						{/if}
					</div>

					<div class="flex flex-wrap items-center gap-2">
						<button type="button" class="btn-ghost" disabled={isUploadingLogo} onclick={() => fileInput?.click()}>
							<Upload size={16} />{app.school.hasLogo ? 'เปลี่ยนโลโก้' : 'อัปโหลดโลโก้'}
						</button>
						{#if app.school.hasLogo}
							<button
								type="button"
								class="btn border border-red-200 bg-white text-red-700 hover:bg-red-50"
								disabled={isUploadingLogo}
								onclick={() => (isRemoveModalOpen = true)}
							>
								<Trash2 size={16} />ลบโลโก้
							</button>
						{/if}
					</div>
				</div>
			</div>

			{#if logoError}
				<p class="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[14px] text-red-700" role="alert">{logoError}</p>
			{/if}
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

<Modal bind:open={isRemoveModalOpen} title="ลบโลโก้โรงเรียน">
	<p class="text-[15px] text-ink-soft">ต้องการลบโลโก้โรงเรียนใช่หรือไม่? ระบบจะกลับไปแสดงไอคอนเริ่มต้นแทน</p>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (isRemoveModalOpen = false)} disabled={isRemovingLogo}>ยกเลิก</button>
		<button class="btn-danger" onclick={confirmRemoveLogo} disabled={isRemovingLogo}>
			{#if isRemovingLogo}<LoaderCircle size={15} class="animate-spin" />{/if}ลบโลโก้
		</button>
	{/snippet}
</Modal>
