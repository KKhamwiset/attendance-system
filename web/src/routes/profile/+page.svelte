<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Forbidden from '#lib/components/Forbidden.svelte';
	import UserAvatar from '#lib/components/UserAvatar.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import ChangePinModal from '#lib/components/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/ChangePasswordModal.svelte';
	import { Save, Upload, Trash2, LoaderCircle, KeyRound, ShieldCheck, Image as ImageIcon } from '@lucide/svelte';

	const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
	const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

	const activeName = $derived(app.user?.name ?? '');
	const activeHasAvatar = $derived(Boolean(app.user?.hasAvatar));
	const activeRoleLabel = $derived(app.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ครูผู้สอน');
	const activeHomerooms = $derived.by(() => {
		const teacherId = app.user?.teacherId;
		if (!teacherId) return [];
		return app.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(teacherId));
	});

	// ----- name form -----
	let displayName = $state('');
	let isSavingName = $state(false);
	let nameError = $state('');

	$effect(() => {
		displayName = activeName;
		nameError = '';
	});

	const isNameChanged = $derived(displayName.trim() !== activeName);

	async function saveName(event: SubmitEvent) {
		event.preventDefault();
		nameError = '';
		const trimmed = displayName.trim();
		if (!trimmed) {
			nameError = 'กรุณากรอกชื่อ';
			return;
		}
		if (isSavingName) return;
		isSavingName = true;
		try {
			await app.runAction(() => app.updateMyProfile(trimmed), 'บันทึกชื่อโปรไฟล์แล้ว');
		} finally {
			isSavingName = false;
		}
	}

	// ----- avatar upload / remove -----
	let fileInput = $state<HTMLInputElement>();
	let isUploadingAvatar = $state(false);
	let isDragging = $state(false);
	let avatarError = $state('');
	let isRemoveModalOpen = $state(false);
	let isRemovingAvatar = $state(false);

	async function processAvatarFile(file: File | undefined) {
		if (!file || isUploadingAvatar) return;
		avatarError = '';
		if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
			avatarError = 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP';
			return;
		}
		if (file.size > MAX_AVATAR_BYTES) {
			avatarError = 'ขนาดไฟล์ต้องไม่เกิน 2 MB';
			return;
		}
		isUploadingAvatar = true;
		try {
			await app.runAction(() => app.uploadMyAvatar(file), 'อัปโหลดรูปโปรไฟล์แล้ว');
		} finally {
			isUploadingAvatar = false;
			if (fileInput) fileInput.value = '';
		}
	}

	function handleFileSelect(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		void processAvatarFile(input.files?.[0]);
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		isDragging = false;
		void processAvatarFile(event.dataTransfer?.files?.[0]);
	}

	async function confirmRemoveAvatar() {
		if (isRemovingAvatar) return;
		isRemovingAvatar = true;
		try {
			if (await app.runAction(() => app.removeMyAvatar(), 'ลบรูปโปรไฟล์แล้ว')) {
				isRemoveModalOpen = false;
			}
		} finally {
			isRemovingAvatar = false;
		}
	}

	// ----- security modals -----
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);
</script>

<svelte:head><title>โปรไฟล์ส่วนตัว · ระบบเช็คชื่อนักเรียน</title></svelte:head>

{#if !app.user}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader title="โปรไฟล์ส่วนตัว" subtitle="จัดการชื่อที่แสดง รูปโปรไฟล์ และความปลอดภัยของบัญชีคุณ" />

	<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
		<div class="space-y-6">
			<!-- Display Name -->
			<section class="card p-6">
				<h2 class="text-[20px] font-semibold">ข้อมูลส่วนตัว</h2>
				<p class="mt-1 text-[14px] text-ink-faint">ชื่อนี้จะแสดงบนแถบเมนูและในระบบเช็คชื่อ</p>

				{#if app.role === 'teacher'}
					<!-- Teacher names appear as "เช็คโดย" on every report, so only the admin changes them. -->
					<div class="mt-5">
						<p class="label">ชื่อ - สกุล</p>
						<input class="input bg-page text-ink-soft" type="text" value={activeName} disabled />
						<p class="mt-2 text-[14px] text-ink-faint">ชื่อครูแก้ได้โดยผู้ดูแลระบบ เพราะใช้แสดงเป็น "เช็คโดย" ในรายงาน</p>
					</div>
				{:else}
				<form class="mt-5 space-y-4" onsubmit={saveName}>
					<div>
						<label class="label" for="profile-name">ชื่อ - สกุล</label>
						<input id="profile-name" class="input" type="text" maxlength={100} required bind:value={displayName} />
					</div>

					{#if app.role === 'admin' && app.user.email}
						<div>
							<p class="label">อีเมลสำหรับเข้าสู่ระบบ</p>
							<input class="input bg-page text-ink-soft" type="email" value={app.user.email} disabled />
						</div>
					{/if}

					{#if nameError}
						<p class="rounded-lg bg-red-50 px-3 py-2 text-[14px] text-red-700" role="alert">{nameError}</p>
					{/if}

					<div class="flex items-center gap-3">
						<button class="btn-primary" type="submit" disabled={isSavingName || !isNameChanged || !displayName.trim()}>
							{#if isSavingName}<LoaderCircle size={16} class="animate-spin" />{:else}<Save size={16} />{/if}
							บันทึกชื่อ
						</button>
						{#if isNameChanged}
							<button type="button" class="btn-ghost" onclick={() => ((displayName = activeName), (nameError = ''))}>คืนค่าเดิม</button>
						{/if}
					</div>
				</form>
				{/if}
			</section>

			<!-- Profile Picture -->
			<section class="card p-6">
				<h2 class="text-[20px] font-semibold">รูปโปรไฟล์</h2>
				<p class="mt-1 text-[14px] text-ink-faint">รองรับไฟล์ PNG, JPG หรือ WebP ขนาดไม่เกิน 2 MB (แนะนำภาพสี่เหลี่ยมจัตุรัส)</p>

				<div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
					<UserAvatar src={app.currentUserAvatarUrl} name={activeName} size="xl" />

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
							aria-label="เลือกหรือลากไฟล์รูปโปรไฟล์มาวาง"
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
							{#if isUploadingAvatar}
								<LoaderCircle size={22} class="animate-spin text-brand-600" />
								<p class="mt-2 text-[14px] font-medium text-ink">กำลังอัปโหลดรูปโปรไฟล์...</p>
							{:else}
								<ImageIcon size={22} class="text-ink-faint" />
								<p class="mt-2 text-[14px] font-medium text-ink">คลิกเพื่อเลือกรูป หรือลากไฟล์มาวางที่นี่</p>
								<p class="mt-0.5 text-[13px] text-ink-faint">PNG, JPG, WebP · สูงสุด 2 MB</p>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<button type="button" class="btn-ghost" disabled={isUploadingAvatar} onclick={() => fileInput?.click()}>
								<Upload size={16} />{activeHasAvatar ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}
							</button>
							{#if activeHasAvatar}
								<button
									type="button"
									class="btn border border-red-200 bg-white text-red-700 hover:bg-red-50"
									disabled={isUploadingAvatar}
									onclick={() => (isRemoveModalOpen = true)}
								>
									<Trash2 size={16} />ลบรูปโปรไฟล์
								</button>
							{/if}
						</div>
					</div>
				</div>

				{#if avatarError}
					<p class="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[14px] text-red-700" role="alert">{avatarError}</p>
				{/if}
			</section>
		</div>

		<!-- Profile Summary + Security -->
		<aside class="space-y-6">
			<section class="card p-6">
				<div class="flex items-center gap-4">
					<UserAvatar src={app.currentUserAvatarUrl} name={activeName} size="lg" />
					<div class="min-w-0">
						<p class="truncate font-display text-[20px] font-semibold text-ink">{activeName}</p>
						<span class="chip mt-1 bg-mark-50 text-mark-700 ring-mark-400/40">{activeRoleLabel}</span>
					</div>
				</div>

				{#if activeHomerooms.length > 0}
					<div class="mt-5 border-t border-line pt-4">
						<p class="field-label mb-2">ครูประจำชั้น</p>
						<div class="flex flex-wrap gap-1.5">
							{#each activeHomerooms as classroom (classroom.id)}
								<span class="chip bg-page text-ink-soft ring-line-strong">{classroom.name}</span>
							{/each}
						</div>
					</div>
				{/if}
			</section>

			<section class="card p-6">
				<div class="flex items-center gap-2 text-[18px] font-semibold text-ink">
					<ShieldCheck size={19} class="text-mark-700" />ความปลอดภัย
				</div>
				<p class="mt-1 text-[14px] text-ink-faint">
					{app.role === 'teacher'
						? 'เมื่อเปลี่ยน PIN เครื่องอื่นที่เข้าสู่ระบบไว้จะถูกออกจากระบบทันที'
						: 'เมื่อเปลี่ยนรหัสผ่าน เครื่องอื่นที่เข้าสู่ระบบผู้ดูแลไว้จะถูกออกจากระบบทันที'}
				</p>
				<div class="mt-4">
					{#if app.role === 'teacher'}
						<button type="button" class="btn-ghost w-full" onclick={() => (isChangePinOpen = true)}>
							<KeyRound size={16} />เปลี่ยน PIN
						</button>
					{:else}
						<button type="button" class="btn-ghost w-full" onclick={() => (isChangePasswordOpen = true)}>
							<KeyRound size={16} />เปลี่ยนรหัสผ่าน
						</button>
					{/if}
				</div>
			</section>
		</aside>
	</div>

	<Modal bind:open={isRemoveModalOpen} title="ลบรูปโปรไฟล์">
		<p class="text-[15px] text-ink-soft">
			ต้องการลบรูปโปรไฟล์ของ <span class="font-medium text-ink">{activeName}</span> ใช่หรือไม่? ระบบจะกลับไปแสดงตัวอักษรย่อแทน
		</p>
		{#snippet footer()}
			<button class="btn-ghost" onclick={() => (isRemoveModalOpen = false)} disabled={isRemovingAvatar}>ยกเลิก</button>
			<button class="btn-danger" onclick={confirmRemoveAvatar} disabled={isRemovingAvatar}>
				{#if isRemovingAvatar}<LoaderCircle size={15} class="animate-spin" />{/if}ลบรูปโปรไฟล์
			</button>
		{/snippet}
	</Modal>

	{#if app.role === 'teacher'}<ChangePinModal bind:open={isChangePinOpen} />{/if}
	{#if app.role === 'admin'}<ChangePasswordModal bind:open={isChangePasswordOpen} />{/if}
{/if}
