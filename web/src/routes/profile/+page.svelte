<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import { formatUserDepartments } from '#lib/utils/departments.js';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import ChangePinModal from '#lib/components/auth/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/auth/ChangePasswordModal.svelte';
	import { Save, Upload, Trash2, LoaderCircle, KeyRound, ShieldCheck, ClipboardCheck, Image as ImageIcon } from '@lucide/svelte';

	const activeName = $derived(authStore.user?.name ?? '');
	const activeHasAvatar = $derived(Boolean(authStore.user?.hasAvatar));
	const activeRoleLabel = $derived(authStore.role === 'admin' ? 'ผู้ดูแลระบบ' : authStore.role === 'student' ? 'นักเรียน' : 'ครูผู้สอน');
	const studentClassroom = $derived(classroomStore.getById(authStore.user?.classroomId ?? ''));
	const activeHomerooms = $derived.by(() => {
		const teacherId = authStore.user?.teacherId;
		if (!teacherId) {
			return [];
		}
		return classroomStore.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(teacherId));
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
		if (isSavingName) {
			return;
		}
		isSavingName = true;
		try {
			await toastStore.runAction(() => authStore.updateProfile(trimmed), 'บันทึกชื่อโปรไฟล์แล้ว');
		} finally {
			isSavingName = false;
		}
	}

	// ----- student nickname -----
	let nickname = $state('');
	let isSavingNickname = $state(false);
	$effect(() => {
		nickname = authStore.user?.nickname ?? '';
	});
	const isNicknameChanged = $derived(nickname.trim() !== (authStore.user?.nickname ?? ''));

	async function saveNickname(event: SubmitEvent) {
		event.preventDefault();
		if (isSavingNickname) {
			return;
		}
		isSavingNickname = true;
		try {
			await toastStore.runAction(() => authStore.updateNickname(nickname.trim()), nickname.trim() ? 'บันทึกชื่อเล่นแล้ว' : 'ลบชื่อเล่นแล้ว');
		} finally {
			isSavingNickname = false;
		}
	}

	// ----- avatar upload / remove -----
	let fileInput = $state<HTMLInputElement>();
	let isUploadingAvatar = $state(false);
	let isDragging = $state(false);
	let isRemoveModalOpen = $state(false);
	let isRemovingAvatar = $state(false);

	async function processAvatarFile(file: File | undefined) {
		if (!file || isUploadingAvatar) {
			return;
		}
		isUploadingAvatar = true;
		try {
			await toastStore.runAction(() => authStore.uploadAvatar(file), 'อัปโหลดรูปโปรไฟล์แล้ว');
		} finally {
			isUploadingAvatar = false;
			if (fileInput) {
				fileInput.value = '';
			}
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
		if (isRemovingAvatar) {
			return;
		}
		isRemovingAvatar = true;
		try {
			if (await toastStore.runAction(() => authStore.removeAvatar(), 'ลบรูปโปรไฟล์แล้ว')) {
				isRemoveModalOpen = false;
			}
		} finally {
			isRemovingAvatar = false;
		}
	}

	// ----- security modals -----
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);
	let isStudentPasswordOpen = $state(false);
	let studentCurrentPassword = $state('');
	let studentNewPassword = $state('');
	let studentConfirmPassword = $state('');
	let studentPasswordError = $state('');
	let isSavingStudentPassword = $state(false);

	function openStudentPasswordModal() {
		studentCurrentPassword = '';
		studentNewPassword = '';
		studentConfirmPassword = '';
		studentPasswordError = '';
		isStudentPasswordOpen = true;
	}

	async function submitStudentPassword(event: SubmitEvent) {
		event.preventDefault();
		studentPasswordError = '';
		if (studentNewPassword.trim().length < 6) {
			studentPasswordError = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร';
			return;
		}
		if (studentNewPassword !== studentConfirmPassword) {
			studentPasswordError = 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน';
			return;
		}
		if (isSavingStudentPassword) {
			return;
		}
		isSavingStudentPassword = true;
		try {
			await authStore.changeStudentPassword(studentCurrentPassword, studentNewPassword);
			isStudentPasswordOpen = false;
			toastStore.show('ตั้งรหัสผ่านส่วนตัวเรียบร้อยแล้ว');
		} catch (error) {
			studentPasswordError = (error as Error).message;
		} finally {
			isSavingStudentPassword = false;
		}
	}
</script>

<svelte:head><title>โปรไฟล์ส่วนตัว · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !authStore.user}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title="โปรไฟล์ส่วนตัว"
		subtitle={authStore.role === 'student' ? 'ตั้งชื่อเล่นและเปลี่ยนรูปโปรไฟล์ของคุณ' : 'จัดการชื่อที่แสดง รูปโปรไฟล์ และความปลอดภัยของบัญชีคุณ'}
	/>

	<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
		<div class="space-y-6">
			<!-- Display Name -->
			<section class="card p-6">
				<h2 class="text-title font-semibold">ข้อมูลส่วนตัว</h2>
				<p class="mt-1 text-small text-ink-faint">ชื่อนี้จะแสดงบนแถบเมนูและในระบบเช็คชื่อ</p>

				{#if authStore.role === 'student'}
					<!-- A student's real name is on official reports, so only their homeroom teacher changes it; the nickname is theirs. -->
					<div class="mt-5 space-y-4">
						<div>
							<Label for="profile-name-locked">ชื่อ - สกุล</Label>
							<Input id="profile-name-locked" class="bg-page text-ink-soft" type="text" value={activeName} disabled />
							<p class="mt-2 text-small text-ink-faint">ชื่อจริงใช้ในรายงานของโรงเรียน ถ้าผิดให้แจ้งครูที่ปรึกษา</p>
						</div>
						<form class="space-y-3" onsubmit={saveNickname}>
							<div>
								<Label for="profile-nickname">ชื่อเล่น <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></Label>
								<Input id="profile-nickname" type="text" maxlength={30} placeholder="เช่น มะปราง" bind:value={nickname} />
								<p class="mt-2 text-small text-ink-faint">ครูจะเห็นชื่อเล่นในรายชื่อห้อง — ไม่แสดงในรายงานที่ทุกคนเปิดดูได้</p>
							</div>
							<Button type="submit" disabled={isSavingNickname || !isNicknameChanged}>
								{#if isSavingNickname}<LoaderCircle size={16} class="animate-spin" />{:else}<Save size={16} />{/if}
								บันทึกชื่อเล่น
							</Button>
						</form>
					</div>
				{:else if authStore.role === 'teacher'}
					<div class="mt-5">
						<p class="label">ฝ่ายที่สังกัด</p>
						{#if formatUserDepartments(authStore.user)}
							<p class="text-body font-semibold text-mark-700">{formatUserDepartments(authStore.user)}</p>
						{:else}
							<p class="text-body text-ink-faint">ยังไม่ได้ระบุฝ่าย</p>
						{/if}
						<p class="mt-2 text-small text-ink-faint">ฝ่ายกำหนดโดยผู้ดูแลระบบ และเป็นตัวกำหนดเมนูที่คุณเห็น</p>
					</div>
					<!-- Teacher names appear as "เช็คโดย" on every report, so only the admin changes them. -->
					<div class="mt-4">
						<Label  for="profile-name-locked">ชื่อ - สกุล</Label>
						<Input id="profile-name-locked" class="bg-page text-ink-soft" type="text" value={activeName} disabled />
						<p class="mt-2 text-small text-ink-faint">ชื่อครูแก้ได้โดยผู้ดูแลระบบ เพราะใช้แสดงเป็น "เช็คโดย" ในรายงาน</p>
					</div>
				{:else}
				<form class="mt-5 space-y-4" onsubmit={saveName}>
					<div>
						<Label  for="profile-name">ชื่อ - สกุล</Label>
						<Input id="profile-name" type="text" maxlength={100} required bind:value={displayName} />
					</div>

					{#if authStore.role === 'admin' && authStore.user.email}
						<div>
							<Label  for="profile-email">อีเมลสำหรับเข้าสู่ระบบ</Label>
							<Input id="profile-email" class="bg-page text-ink-soft" type="email" value={authStore.user.email} disabled />
						</div>
					{/if}

					{#if nameError}
						<Alert class="text-small">{nameError}</Alert>
					{/if}

					<div class="flex items-center gap-3">
						<Button type="submit" disabled={isSavingName || !isNameChanged || !displayName.trim()}>
							{#if isSavingName}<LoaderCircle size={16} class="animate-spin" />{:else}<Save size={16} />{/if}
							บันทึกชื่อ
						</Button>
						{#if isNameChanged}
							<Button variant="outline" onclick={() => ((displayName = activeName), (nameError = ''))}>คืนค่าเดิม</Button>
						{/if}
					</div>
				</form>
				{/if}
			</section>

			<!-- Profile Picture -->
			<section class="card p-6">
				<h2 class="text-title font-semibold">รูปโปรไฟล์</h2>
				<p class="mt-1 text-small text-ink-faint">ใช้รูปจากมือถือได้เลย ไม่เกิน 15 MB — ระบบย่อให้เอง (แนะนำภาพสี่เหลี่ยมจัตุรัส)</p>

				<div class="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
					<UserAvatar src={authStore.currentAvatarUrl} name={activeName} size="xl" />

					<div class="min-w-0 flex-1 space-y-3">
						<input
							bind:this={fileInput}
							type="file"
							accept="image/*"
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
								<p class="mt-2 text-small font-medium text-ink">กำลังอัปโหลดรูปโปรไฟล์...</p>
							{:else}
								<ImageIcon size={22} class="text-ink-faint" />
								<p class="mt-2 text-small font-medium text-ink">คลิกเพื่อเลือกรูป หรือลากไฟล์มาวางที่นี่</p>
								<p class="mt-0.5 text-caption text-ink-faint">JPG, PNG, WebP · สูงสุด 15 MB</p>
							{/if}
						</div>

						<div class="flex flex-wrap items-center gap-2">
							<Button variant="outline" disabled={isUploadingAvatar} onclick={() => fileInput?.click()}>
								<Upload size={16} />{activeHasAvatar ? 'เปลี่ยนรูปโปรไฟล์' : 'อัปโหลดรูปโปรไฟล์'}
							</Button>
							{#if activeHasAvatar}
								<Button
									variant="outline-destructive"
									disabled={isUploadingAvatar}
									onclick={() => (isRemoveModalOpen = true)}
								>
									<Trash2 size={16} />ลบรูปโปรไฟล์
								</Button>
							{/if}
						</div>
					</div>
				</div>

			</section>
		</div>

		<!-- Profile Summary + Security -->
		<aside class="space-y-6">
			<section class="card p-6">
				<div class="flex items-center gap-4">
					<UserAvatar src={authStore.currentAvatarUrl} name={activeName} size="lg" />
					<div class="min-w-0">
						{#if formatUserDepartments(authStore.user)}
							<p class="text-small font-semibold text-mark-700">{formatUserDepartments(authStore.user)}</p>
						{/if}
						<p class="truncate font-display text-title font-semibold text-ink">{activeName}</p>
						<Badge class="mt-1"><ShieldCheck size={13} class="shrink-0 text-mark-700" />{activeRoleLabel}</Badge>
					</div>
				</div>

				{#if authStore.role === 'student'}
					<div class="mt-5 space-y-3 border-t border-line pt-4">
						{#if studentClassroom}
							<p class="text-body text-ink-soft">ห้อง <Badge>{studentClassroom.name}</Badge></p>
						{/if}
						<Button variant="outline" class="w-full" href="/report/student/{authStore.user.id}">
							<ClipboardCheck size={16} />ดูการมาเรียนของฉัน
						</Button>
					</div>
				{/if}

				{#if activeHomerooms.length > 0}
					<div class="mt-5 border-t border-line pt-4">
						<p class="field-label mb-2">ครูที่ปรึกษา</p>
						<div class="flex flex-wrap gap-1.5">
							{#each activeHomerooms as classroom (classroom.id)}
								<Badge>{classroom.name}</Badge>
							{/each}
						</div>
					</div>
				{/if}
			</section>

			<section class="card p-6">
				<div class="flex items-center gap-2 text-title font-semibold text-ink">
					<ShieldCheck size={19} class="text-mark-700" />ความปลอดภัย
				</div>
				<p class="mt-1 text-small text-ink-faint">
					{authStore.role === 'teacher'
						? 'เมื่อเปลี่ยน PIN เครื่องอื่นที่เข้าสู่ระบบไว้จะถูกออกจากระบบทันที'
						: authStore.role === 'student'
							? authStore.user.hasCustomPassword
								? 'บัญชีของคุณตั้งรหัสผ่านส่วนตัวแล้ว เพื่อปกป้องข้อมูลใบลาและคะแนนความประพฤติ (หากลืมรหัส ให้แจ้งครูที่ปรึกษารีเซ็ตได้)'
								: 'แนะนำให้ตั้งรหัสผ่านส่วนตัวแทนรหัสเริ่มต้น (รหัสนักเรียน+เลขที่) เพื่อปกป้องเอกสารใบลาและคะแนนความประพฤติของคุณ'
							: 'เมื่อเปลี่ยนรหัสผ่าน เครื่องอื่นที่เข้าสู่ระบบผู้ดูแลไว้จะถูกออกจากระบบทันที'}
				</p>
				<div class="mt-4">
					{#if authStore.role === 'teacher'}
						<Button variant="outline" class="w-full" onclick={() => (isChangePinOpen = true)}>
							<KeyRound size={16} />เปลี่ยน PIN
						</Button>
					{:else if authStore.role === 'student'}
						<Button variant="outline" class="w-full" onclick={openStudentPasswordModal}>
							<KeyRound size={16} />{authStore.user.hasCustomPassword ? 'เปลี่ยนรหัสผ่านส่วนตัว' : 'ตั้งรหัสผ่านส่วนตัว'}
						</Button>
					{:else}
						<Button variant="outline" class="w-full" onclick={() => (isChangePasswordOpen = true)}>
							<KeyRound size={16} />เปลี่ยนรหัสผ่าน
						</Button>
					{/if}
				</div>
			</section>
		</aside>
	</div>

	<Modal bind:open={isRemoveModalOpen} title="ลบรูปโปรไฟล์">
		<p class="text-body text-ink-soft">
			ต้องการลบรูปโปรไฟล์ของ <span class="font-medium text-ink">{activeName}</span> ใช่หรือไม่? ระบบจะกลับไปแสดงตัวอักษรย่อแทน
		</p>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (isRemoveModalOpen = false)} disabled={isRemovingAvatar}>ยกเลิก</Button>
			<Button variant="destructive" onclick={confirmRemoveAvatar} disabled={isRemovingAvatar}>
				{#if isRemovingAvatar}<LoaderCircle size={15} class="animate-spin" />{/if}ลบรูปโปรไฟล์
			</Button>
		{/snippet}
	</Modal>

	{#if authStore.role === 'teacher'}<ChangePinModal bind:open={isChangePinOpen} />{/if}
	{#if authStore.role === 'admin'}<ChangePasswordModal bind:open={isChangePasswordOpen} />{/if}
	{#if authStore.role === 'student'}
		<Modal bind:open={isStudentPasswordOpen} title={authStore.user.hasCustomPassword ? 'เปลี่ยนรหัสผ่านส่วนตัว' : 'ตั้งรหัสผ่านส่วนตัว'}>
			<form id="student-password-form" class="space-y-4" onsubmit={submitStudentPassword}>
				<div>
					<Label for="student-current-pw">{authStore.user.hasCustomPassword ? 'รหัสผ่านเดิม' : 'รหัสผ่านเริ่มต้น (รหัสนักเรียน+เลขที่)'}</Label>
					<Input id="student-current-pw" type="password" required autocomplete="current-password" bind:value={studentCurrentPassword} />
				</div>
				<div>
					<Label for="student-new-pw">รหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร)</Label>
					<Input id="student-new-pw" type="password" required minlength={6} autocomplete="new-password" bind:value={studentNewPassword} />
				</div>
				<div>
					<Label for="student-confirm-pw">ยืนยันรหัสผ่านใหม่</Label>
					<Input id="student-confirm-pw" type="password" required minlength={6} autocomplete="new-password" bind:value={studentConfirmPassword} />
				</div>
				{#if studentPasswordError}
					<Alert>{studentPasswordError}</Alert>
				{/if}
			</form>
			{#snippet footer()}
				<Button variant="outline" onclick={() => (isStudentPasswordOpen = false)} disabled={isSavingStudentPassword}>ยกเลิก</Button>
				<Button type="submit" form="student-password-form" disabled={isSavingStudentPassword}>
					{#if isSavingStudentPassword}<LoaderCircle size={15} class="animate-spin" />{/if}บันทึกรหัสผ่าน
				</Button>
			{/snippet}
		</Modal>
	{/if}
{/if}
