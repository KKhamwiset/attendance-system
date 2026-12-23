<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import LoginBackdrop from '#lib/components/auth/LoginBackdrop.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { Teacher } from '#lib/types.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { PIN_LENGTH } from '#lib/utils/attendance.js';
	import SchoolBrand from '#lib/components/ui/SchoolBrand.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { ArrowLeft, Backpack, GraduationCap, LoaderCircle, Search, X } from '@lucide/svelte';

	// Remember who signed in last on this device so the name (or student code) is preselected next time.
	const LAST_TEACHER_STORAGE_KEY = 'last-teacher';
	const LAST_STUDENT_CODE_STORAGE_KEY = 'last-student-code';
	const readStored = (key: string) => {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	};
	// ?teacher=<id> comes from the QR code on the printed PIN handout
	const linkedTeacherId = page.url.searchParams.get('teacher');
	const lastTeacherId = linkedTeacherId ?? readStored(LAST_TEACHER_STORAGE_KEY);
	const lastStudentCode = readStored(LAST_STUDENT_CODE_STORAGE_KEY);

	type LoginKind = 'teacher' | 'student';
	// ?as=student (from the landing page), else whoever signed in last on this device
	let loginKind = $state<LoginKind>(page.url.searchParams.get('as') === 'student' || (!linkedTeacherId && lastStudentCode && !lastTeacherId) ? 'student' : 'teacher');
	let isSubmitting = $state(false);
	let errorMessage = $state('');

	function switchKind(next: string) {
		loginKind = next as LoginKind;
		errorMessage = '';
		pin = studentPassword = '';
	}

	// ----- student: student code + password (the student code followed by เลขที่) -----
	let studentCode = $state(lastStudentCode ?? '');
	let studentPassword = $state('');
	let studentPasswordInput = $state<HTMLInputElement | null>(null);
	async function submitStudentSignIn(event: SubmitEvent) {
		event.preventDefault();
		const code = studentCode.trim();
		if (!code || !studentPassword) {
			return;
		}
		isSubmitting = true;
		errorMessage = '';
		try {
			await authStore.loginStudent(code, studentPassword);
			try {
				localStorage.setItem(LAST_STUDENT_CODE_STORAGE_KEY, code);
			} catch {}
			const targetPath = authStore.user?.id ? `/report/student/${authStore.user.id}` : '/profile';
			await goto(targetPath);
			toastStore.show(`ยินดีต้อนรับ ${authStore.user?.nickname || authStore.user?.name || ''}`);
		} catch (error) {
			errorMessage = (error as Error).message;
			studentPassword = '';
			studentPasswordInput?.focus();
		} finally {
			isSubmitting = false;
		}
	}

	// ----- teacher: name + PIN -----
	let selectedTeacher = $state<Teacher | undefined>(teacherStore.getById(lastTeacherId));
	let nameSearch = $state('');
	let pin = $state('');
	let pinInput = $state<HTMLInputElement | null>(null);
	const matchingTeachers = $derived(
		teacherStore.teachers.filter((teacher) => !nameSearch.trim() || teacher.name.toLowerCase().includes(nameSearch.trim().toLowerCase())).slice(0, 8)
	);

	function selectTeacher(teacher: Teacher) {
		selectedTeacher = teacher;
		nameSearch = '';
		pin = '';
		errorMessage = '';
		queueMicrotask(() => pinInput?.focus());
	}
	/** Keep digits only; signing in happens when the teacher presses the button (or Enter). */
	function handlePinInput() {
		pin = pin.replace(/\D/g, '').slice(0, PIN_LENGTH);
	}
	async function submitTeacherSignIn(event?: SubmitEvent) {
		event?.preventDefault();
		if (!selectedTeacher || pin.length !== PIN_LENGTH) {
			return;
		}
		isSubmitting = true;
		errorMessage = '';
		try {
			await authStore.loginTeacher(selectedTeacher.id, pin);
			try {
				localStorage.setItem(LAST_TEACHER_STORAGE_KEY, selectedTeacher.id);
			} catch {}
			const welcomeName = authStore.user?.name ?? selectedTeacher.name;
			await goto('/teacher');
			toastStore.show(`ยินดีต้อนรับ ครู ${welcomeName}`);
		} catch (error) {
			errorMessage = (error as Error).message;
			pin = '';
			pinInput?.focus();
		} finally {
			isSubmitting = false;
		}
	}
</script>

<svelte:head><title>{loginKind === 'student' ? 'เข้าสู่ระบบนักเรียน' : 'เข้าสู่ระบบครู'} · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<div class="sheet-page">
	<LoginBackdrop />
	<!-- one card holds the school, the form and the way out -->
	<div class="card lift relative z-10 w-full max-w-sm overflow-hidden">
		<a href="/" class="flex items-center gap-3.5 border-b border-line bg-page px-6 py-5">
			<SchoolBrand variant="light" size="lg" />
		</a>

		<div class="p-6">
			<ToggleGroup.Root type="single" class="tab-strip mb-5 w-full" aria-label="เข้าสู่ระบบในฐานะ" value={loginKind} onValueChange={switchKind}>
				<ToggleGroup.Item value="teacher" class="flex-1 justify-center"><GraduationCap size={17} />ครู</ToggleGroup.Item>
				<ToggleGroup.Item value="student" class="flex-1 justify-center"><Backpack size={17} />นักเรียน</ToggleGroup.Item>
			</ToggleGroup.Root>

			{#if loginKind === 'student'}
			<h1 class="text-display font-semibold">เข้าสู่ระบบนักเรียน</h1>
			<p class="mt-1 text-body text-ink-faint">รหัสผ่านคือรหัสนักเรียนต่อด้วยเลขที่ — เครื่องนี้จะจำไว้ ไม่ต้องใส่ใหม่ทุกครั้ง</p>

			<form class="mt-6 space-y-4" onsubmit={submitStudentSignIn}>
				<div>
					<Label for="student-code">รหัสนักเรียน</Label>
					<!-- svelte-ignore a11y_autofocus -->
					<Input
						id="student-code"
						class="mono h-12 text-lead"
						inputmode="numeric"
						autocomplete="username"
						maxlength={30}
						bind:value={studentCode}
						autofocus={!studentCode}
					/>
				</div>
				<div>
					<Label for="student-password">รหัสผ่าน</Label>
					<!-- svelte-ignore a11y_autofocus -->
					<Input
						id="student-password"
						bind:ref={studentPasswordInput}
						class="mono h-12 text-lead"
						type="password"
						autocomplete="current-password"
						maxlength={40}
						bind:value={studentPassword}
						aria-describedby="student-password-hint"
						autofocus={!!studentCode}
					/>
					<p id="student-password-hint" class="mt-1.5 text-small text-ink-faint">เช่น รหัส 64001 เลขที่ 12 → 6400112</p>
				</div>

				{#if errorMessage}<Alert>{errorMessage}</Alert>{/if}

				<Button type="submit" class="w-full" disabled={isSubmitting || !studentCode.trim() || !studentPassword}
					>{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</Button>
			</form>
			<p class="mt-4 text-center text-small text-ink-faint">เข้าไม่ได้? ตรวจรหัสนักเรียนและเลขที่กับครูที่ปรึกษา</p>
			{:else}
			<h1 class="text-display font-semibold">เข้าสู่ระบบครู</h1>
			<p class="mt-1 text-body text-ink-faint">เลือกชื่อแล้วใส่ PIN {PIN_LENGTH} หลัก — เครื่องนี้จะจำไว้ ไม่ต้องใส่ใหม่ทุกครั้ง</p>

			<form class="mt-6 space-y-4" onsubmit={submitTeacherSignIn}>
				<div>
					<p class="label">ชื่อครู</p>
					{#if selectedTeacher}
						<div class="flex h-12 items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3">
							<div class="flex min-w-0 items-center gap-2.5">
								<UserAvatar src={avatarStore.getUrl('TEACHER', selectedTeacher.id, selectedTeacher.hasAvatar)} name={selectedTeacher.name} size="sm" />
								<span class="truncate text-lead font-medium text-brand-900">{selectedTeacher.name}</span>
							</div>
							<button
								type="button"
								class="flex shrink-0 items-center gap-1 text-small text-ink-faint hover:text-ink"
								onclick={() => (selectedTeacher = undefined)}
							>
								<X size={14} />เปลี่ยน
							</button>
						</div>
					{:else}
						<div class="relative">
							<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
							<!-- svelte-ignore a11y_autofocus -->
							<Input class="h-11 pl-9" placeholder="พิมพ์ชื่อเพื่อค้นหา" aria-label="ค้นหาชื่อครู" bind:value={nameSearch} autofocus />
						</div>
						<ul class="mt-2 max-h-[244px] divide-y divide-line overflow-y-auto border-y border-line" aria-label="รายชื่อครู">
							{#each matchingTeachers as teacher (teacher.id)}
								<li>
									<button
										type="button"
										class="flex h-12 w-full items-center gap-2.5 px-3 text-left text-lead text-ink hover:bg-page"
										onclick={() => selectTeacher(teacher)}
									>
										<UserAvatar src={avatarStore.getUrl('TEACHER', teacher.id, teacher.hasAvatar)} name={teacher.name} size="sm" />
										<span class="truncate">{teacher.name}</span>
									</button>
								</li>
							{:else}
								<li class="px-3 py-4 text-center text-body text-ink-faint">ไม่พบชื่อ “{nameSearch}”</li>
							{/each}
						</ul>
						{#if matchingTeachers.length > 5}
							<p class="mt-1.5 text-caption text-ink-faint">เลื่อนลงหรือพิมพ์ชื่อด้านบนเพื่อค้นหาครู</p>
						{/if}
					{/if}
				</div>

				{#if selectedTeacher}
					<div>
						<Label  for="pin">PIN</Label>
						<Input
							id="pin"
							bind:ref={pinInput}
							class="mono h-12 text-center text-display tracking-[0.5em]"
							type="password"
							inputmode="numeric"
							autocomplete="off"
							maxlength={PIN_LENGTH}
							placeholder="••••"
							bind:value={pin}
							oninput={handlePinInput}
						/>
					</div>
				{/if}

				{#if errorMessage}<Alert>{errorMessage}</Alert>{/if}

				{#if selectedTeacher}
					<Button type="submit" class="w-full" disabled={isSubmitting || pin.length !== PIN_LENGTH}
						>{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</Button>
				{/if}
			</form>
			<p class="mt-4 text-center text-small text-ink-faint">ลืม PIN? ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</p>
			{/if}
		</div>

		<div class="flex items-center justify-between border-t border-line px-6 text-small text-ink-faint">
			<a href="/" class="inline-flex h-11 items-center gap-1 hover:text-ink"><ArrowLeft size={14} />กลับหน้าแรก</a>
			<a href="/admin" class="inline-flex h-11 items-center hover:text-ink">เข้าสู่ระบบผู้ดูแล</a>
		</div>
	</div>
</div>
