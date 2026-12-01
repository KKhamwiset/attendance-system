<script lang="ts">
	import { page } from '$app/state';
	import { app } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Forbidden from '#lib/components/Forbidden.svelte';
	import UserAvatar from '#lib/components/UserAvatar.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import ChangePinModal from '#lib/components/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/ChangePasswordModal.svelte';
	import { Save, Upload, Trash2, LoaderCircle, KeyRound, ShieldCheck, Image as ImageIcon, Users } from '@lucide/svelte';

	const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
	const ALLOWED_AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

	// Admin can edit either their own profile ('self') or any teacher's profile by teacherId.
	let targetKey = $state<string>('self');

	$effect(() => {
		const requestedTeacherId = page.url.searchParams.get('teacherId');
		if (app.role === 'admin' && requestedTeacherId && app.getTeacher(requestedTeacherId)) {
			targetKey = requestedTeacherId;
		} else if (app.role !== 'admin') {
			targetKey = 'self';
		}
	});

	const editingTeacher = $derived(app.role === 'admin' && targetKey !== 'self' ? app.getTeacher(targetKey) : undefined);
	const isEditingOwnProfile = $derived(!editingTeacher);

	const activeName = $derived(editingTeacher ? editingTeacher.name : (app.user?.name ?? ''));
	const activeHasAvatar = $derived(editingTeacher ? Boolean(editingTeacher.hasAvatar) : Boolean(app.user?.hasAvatar));
	const activeAvatarUrl = $derived(
		editingTeacher
			? app.getAvatarUrl('TEACHER', editingTeacher.id, editingTeacher.hasAvatar)
			: app.currentUserAvatarUrl
	);
	const activeRoleLabel = $derived(editingTeacher ? 'ครูผู้สอน' : app.role === 'admin' ? 'ผู้ดูแลระบบ' : 'ครูผู้สอน');
	const activeHomerooms = $derived.by(() => {
		const teacherId = editingTeacher ? editingTeacher.id : app.user?.teacherId;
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
			if (editingTeacher) {
				const homeroomIds = app.classrooms.filter((c) => c.homeroomTeacherIds.includes(editingTeacher.id)).map((c) => c.id);
				await app.runAction(() => app.upsertTeacher({ id: editingTeacher.id, name: trimmed }, homeroomIds), 'บันทึกชื่อครูแล้ว');
			} else {
				await app.runAction(() => app.updateMyProfile(trimmed), 'บันทึกชื่อโปรไฟล์แล้ว');
			}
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
			if (editingTeacher) {
				await app.runAction(() => app.uploadTeacherAvatar(editingTeacher.id, file), `อัปโหลดรูปโปรไฟล์ของครู${editingTeacher.name}แล้ว`);
			} else {
				await app.runAction(() => app.uploadMyAvatar(file), 'อัปโหลดรูปโปรไฟล์แล้ว');
			}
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
			const ok = editingTeacher
				? await app.runAction(() => app.removeTeacherAvatar(editingTeacher.id), `ลบรูปโปรไฟล์ของครู${editingTeacher.name}แล้ว`)
				: await app.runAction(() => app.removeMyAvatar(), 'ลบรูปโปรไฟล์แล้ว');
			if (ok) isRemoveModalOpen = false;
		} finally {
			isRemovingAvatar = false;
		}
	}

	// ----- security modals (own profile) -----
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);
</script>

<svelte:head><title>โปรไฟล์ส่วนตัว · ระบบเช็คชื่อนักเรียน</title></svelte:head>

{#if !app.user}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title={editingTeacher ? `โปรไฟล์ครู · ${editingTeacher.name}` : 'โปรไฟล์ส่วนตัว'}
		subtitle={editingTeacher
			? 'แก้ไขชื่อและรูปโปรไฟล์ของครูด้วยสิทธิ์ผู้ดูแลระบบ'
			: 'จัดการชื่อที่แสดง รูปโปรไฟล์ และความปลอดภัยของบัญชีคุณ'}
	/>

	{#if app.role === 'admin'}
		<section class="card mb-6 p-4 sm:p-5">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex items-center gap-2.5">
					<span class="flex size-9 items-center justify-center rounded-lg bg-mark-50 text-mark-700"><Users size={18} /></span>
					<div>
						<p class="text-[15px] font-semibold text-ink">เลือกบัญชีที่ต้องการแก้ไข (สิทธิ์ผู้ดูแลระบบ)</p>
						<p class="text-[13px] text-ink-faint">ผู้ดูแลสามารถแก้ชื่อและรูปโปรไฟล์ของตนเองหรือของครูทุกคนได้</p>
					</div>
				</div>
				<select
					aria-label="เลือกบัญชีที่ต้องการแก้ไข"
					class="input w-full sm:w-72"
					bind:value={targetKey}
				>
					<option value="self">บัญชีของฉัน ({app.user.name} · ผู้ดูแลระบบ)</option>
					{#each app.teachers as teacher (teacher.id)}
						<option value={teacher.id}>ครู {teacher.name}</option>
					{/each}
				</select>
			</div>
		</section>
	{/if}

	<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
		<div class="space-y-6">
			<!-- Display Name -->
			<section class="card p-6">
				<h2 class="text-[20px] font-semibold">ข้อมูลส่วนตัว</h2>
				<p class="mt-1 text-[14px] text-ink-faint">
					{editingTeacher ? 'ชื่อนี้จะแสดงในหน้าเข้าสู่ระบบครูและประวัติการเช็คชื่อ' : 'ชื่อนี้จะแสดงบนแถบเมนูและในระบบเช็คชื่อ'}
				</p>

				<form class="mt-5 space-y-4" onsubmit={saveName}>
					<div>
						<label class="label" for="profile-name">ชื่อ - สกุล</label>
						<input
							id="profile-name"
							class="input"
							type="text"
							maxlength={100}
							required
							bind:value={displayName}
						/>
					</div>

					{#if isEditingOwnProfile && app.role === 'admin' && app.user.email}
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
			</section>

			<!-- Profile Picture -->
			<section class="card p-6">
				<h2 class="text-[20px] font-semibold">รูปโปรไฟล์</h2>
				<p class="mt-1 text-[14px] text-ink-faint">รองรับไฟล์ PNG, JPG หรือ WebP ขนาดไม่เกิน 2 MB (แนะนำภาพสี่เหลี่ยมจัตุรัส)</p>

				<div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
					<UserAvatar src={activeAvatarUrl} name={activeName} size="xl" />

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
					<UserAvatar src={activeAvatarUrl} name={activeName} size="lg" />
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

			{#if isEditingOwnProfile}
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
			{/if}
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
