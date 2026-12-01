<script lang="ts">
	import { goto } from '$app/navigation';
	import { app, PIN_LENGTH, type Teacher } from '#lib/store.svelte.js';
	import { School, LoaderCircle, Search, X, ArrowLeft } from '@lucide/svelte';

	// Remember who signed in last on this device so the name is preselected next time.
	const LAST_TEACHER_STORAGE_KEY = 'last-teacher';
	const lastTeacherId = (() => {
		try {
			return localStorage.getItem(LAST_TEACHER_STORAGE_KEY);
		} catch {
			return null;
		}
	})();

	let signInMode = $state<'teacher' | 'admin'>('teacher');
	let isSubmitting = $state(false);
	let errorMessage = $state('');

	// ----- teacher: name + PIN -----
	let selectedTeacher = $state<Teacher | undefined>(app.getTeacher(lastTeacherId));
	let nameSearch = $state('');
	let pin = $state('');
	let pinInput = $state<HTMLInputElement>();
	const matchingTeachers = $derived(
		app.teachers.filter((teacher) => !nameSearch.trim() || teacher.name.toLowerCase().includes(nameSearch.trim().toLowerCase())).slice(0, 8)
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
		if (!selectedTeacher || pin.length !== PIN_LENGTH) return;
		isSubmitting = true;
		errorMessage = '';
		try {
			await app.loginTeacher(selectedTeacher.id, pin);
			try {
				localStorage.setItem(LAST_TEACHER_STORAGE_KEY, selectedTeacher.id);
			} catch {}
			app.showToast(`ยินดีต้อนรับ ครู${app.user?.name}`);
			goto('/teacher');
		} catch (error) {
			errorMessage = (error as Error).message;
			pin = '';
			pinInput?.focus();
		} finally {
			isSubmitting = false;
		}
	}

	// ----- admin: email + password -----
	let email = $state('');
	let password = $state('');
	async function submitAdminSignIn(event: SubmitEvent) {
		event.preventDefault();
		isSubmitting = true;
		errorMessage = '';
		try {
			await app.loginAdmin(email, password);
			goto('/admin/rooms');
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isSubmitting = false;
		}
	}
	function switchSignInMode(nextMode: 'teacher' | 'admin') {
		signInMode = nextMode;
		errorMessage = '';
	}
</script>

<div class="flex min-h-screen items-center justify-center p-6">
	<div class="w-full max-w-sm">
		<a href="/" class="mb-8 inline-flex items-center gap-3">
			<span class="flex size-10 items-center justify-center rounded-xl bg-rail text-mark-400"><School size={21} /></span>
			<span class="leading-tight">
				<span class="block font-display text-[19px] font-semibold text-ink">เช็คชื่อ</span>
				<span class="block text-[14px] text-ink-faint">โรงเรียนตัวอย่างวิทยา</span>
			</span>
		</a>

		<div class="card p-6">
			{#if signInMode === 'teacher'}
				<h1 class="text-[26px] font-semibold">เข้าสู่ระบบครู</h1>
				<p class="mt-1 text-[15px] text-ink-faint">เลือกชื่อแล้วใส่ PIN {PIN_LENGTH} หลัก — เครื่องนี้จะจำไว้ ไม่ต้องใส่ใหม่ทุกครั้ง</p>

				<form class="mt-6 space-y-4" onsubmit={submitTeacherSignIn}>
					<div>
						<p class="label">ชื่อครู</p>
						{#if selectedTeacher}
							<div class="flex h-11 items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-3">
								<span class="text-[16px] font-medium text-brand-900">{selectedTeacher.name}</span>
								<button
									type="button"
									class="flex items-center gap-1 text-[14px] text-ink-faint hover:text-ink"
									onclick={() => (selectedTeacher = undefined)}
								>
									<X size={14} />เปลี่ยน
								</button>
							</div>
						{:else}
							<div class="relative">
								<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
								<!-- svelte-ignore a11y_autofocus -->
								<input class="input h-11 pl-9" placeholder="พิมพ์ชื่อเพื่อค้นหา" aria-label="ค้นหาชื่อครู" bind:value={nameSearch} autofocus />
							</div>
							<ul class="mt-2 max-h-[244px] divide-y divide-line overflow-y-auto rounded-lg border border-line" aria-label="รายชื่อครู">
								{#each matchingTeachers as teacher (teacher.id)}
									<li>
										<button
											type="button"
											class="flex h-12 w-full items-center px-3.5 text-left text-[16px] text-ink hover:bg-page"
											onclick={() => selectTeacher(teacher)}>{teacher.name}</button
										>
									</li>
								{:else}
									<li class="px-3 py-4 text-center text-[15px] text-ink-faint">ไม่พบชื่อ “{nameSearch}”</li>
								{/each}
							</ul>
							{#if matchingTeachers.length > 5}
								<p class="mt-1.5 text-[13px] text-ink-faint">เลื่อนลงหรือพิมพ์ชื่อด้านบนเพื่อค้นหาครู</p>
							{/if}
						{/if}
					</div>

					{#if selectedTeacher}
						<div>
							<label class="label" for="pin">PIN</label>
							<input
								id="pin"
								bind:this={pinInput}
								class="input mono h-12 text-center text-[26px] tracking-[0.5em]"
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

					{#if errorMessage}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[15px] text-rose-700" role="alert">{errorMessage}</p>{/if}

					{#if selectedTeacher}
						<button class="btn-primary w-full" disabled={isSubmitting || pin.length !== PIN_LENGTH}
							>{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button
						>
					{/if}
				</form>
				<p class="mt-4 text-center text-[14px] text-ink-faint">ลืม PIN? ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</p>
			{:else}
				<h1 class="text-[26px] font-semibold">ผู้ดูแลระบบ</h1>
				<p class="mt-1 text-[15px] text-ink-faint">เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน</p>
				<form class="mt-6 space-y-4" onsubmit={submitAdminSignIn}>
					<div>
						<label class="label" for="email">อีเมล</label>
						<input id="email" class="input" type="email" autocomplete="username" required bind:value={email} />
					</div>
					<div>
						<label class="label" for="password">รหัสผ่าน</label>
						<input id="password" class="input" type="password" autocomplete="current-password" required bind:value={password} />
					</div>
					{#if errorMessage}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[15px] text-rose-700" role="alert">{errorMessage}</p>{/if}
					<button class="btn-primary w-full" disabled={isSubmitting}
						>{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button
					>
				</form>
			{/if}
		</div>

		<p class="mt-4 text-center">
			{#if signInMode === 'teacher'}
				<button class="text-[14px] text-ink-faint hover:text-ink-soft" onclick={() => switchSignInMode('admin')}>เข้าสู่ระบบผู้ดูแล</button>
			{:else}
				<button class="inline-flex items-center gap-1 text-[14px] text-ink-faint hover:text-ink" onclick={() => switchSignInMode('teacher')}
					><ArrowLeft size={14} />กลับไปหน้าครู</button
				>
			{/if}
		</p>
	</div>
</div>
