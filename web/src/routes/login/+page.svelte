<script lang="ts">
	import LoginBackdrop from '#lib/components/LoginBackdrop.svelte';
	import { goto } from '$app/navigation';
	import type { Teacher } from '#lib/types.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { rosterStore } from '#lib/stores/roster.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { PIN_LENGTH } from '#lib/utils/attendance.js';
	import SchoolBrand from '#lib/components/SchoolBrand.svelte';
	import UserAvatar from '#lib/components/UserAvatar.svelte';
	import { LoaderCircle, Search, X } from '@lucide/svelte';

	// Remember who signed in last on this device so the name is preselected next time.
	const LAST_TEACHER_STORAGE_KEY = 'last-teacher';
	const lastTeacherId = (() => {
		try {
			return localStorage.getItem(LAST_TEACHER_STORAGE_KEY);
		} catch {
			return null;
		}
	})();

	let isSubmitting = $state(false);
	let errorMessage = $state('');

	// ----- teacher: name + PIN -----
	let selectedTeacher = $state<Teacher | undefined>(rosterStore.getTeacher(lastTeacherId));
	let nameSearch = $state('');
	let pin = $state('');
	let pinInput = $state<HTMLInputElement>();
	const matchingTeachers = $derived(
		rosterStore.teachers.filter((teacher) => !nameSearch.trim() || teacher.name.toLowerCase().includes(nameSearch.trim().toLowerCase())).slice(0, 8)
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
			toastStore.show(`ยินดีต้อนรับ ครู${welcomeName}`);
		} catch (error) {
			errorMessage = (error as Error).message;
			pin = '';
			pinInput?.focus();
		} finally {
			isSubmitting = false;
		}
	}
</script>

<svelte:head><title>เข้าสู่ระบบครู · ระบบเช็คชื่อนักเรียน</title></svelte:head>

<div class="sheet-page">
	<LoginBackdrop />
	<div class="relative z-10 w-full max-w-sm">
		<a href="/" class="mb-8 inline-flex max-w-full items-center gap-3">
			<SchoolBrand variant="light" />
		</a>

		<div class="card lift p-6">
			<h1 class="text-[26px] font-semibold">เข้าสู่ระบบครู</h1>
			<p class="mt-1 text-[15px] text-ink-faint">เลือกชื่อแล้วใส่ PIN {PIN_LENGTH} หลัก — เครื่องนี้จะจำไว้ ไม่ต้องใส่ใหม่ทุกครั้ง</p>

			<form class="mt-6 space-y-4" onsubmit={submitTeacherSignIn}>
				<div>
					<p class="label">ชื่อครู</p>
					{#if selectedTeacher}
						<div class="flex h-12 items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3">
							<div class="flex min-w-0 items-center gap-2.5">
								<UserAvatar src={avatarStore.getUrl('TEACHER', selectedTeacher.id, selectedTeacher.hasAvatar)} name={selectedTeacher.name} size="sm" />
								<span class="truncate text-[16px] font-medium text-brand-900">{selectedTeacher.name}</span>
							</div>
							<button
								type="button"
								class="flex shrink-0 items-center gap-1 text-[14px] text-ink-faint hover:text-ink"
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
						<ul class="mt-2 max-h-[244px] divide-y divide-line overflow-y-auto border-y border-line" aria-label="รายชื่อครู">
							{#each matchingTeachers as teacher (teacher.id)}
								<li>
									<button
										type="button"
										class="flex h-12 w-full items-center gap-2.5 px-3 text-left text-[16px] text-ink hover:bg-page"
										onclick={() => selectTeacher(teacher)}
									>
										<UserAvatar src={avatarStore.getUrl('TEACHER', teacher.id, teacher.hasAvatar)} name={teacher.name} size="sm" />
										<span class="truncate">{teacher.name}</span>
									</button>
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

				{#if errorMessage}<p class="rounded-lg bg-absent-50 px-3 py-2 text-[15px] text-absent-ink" role="alert">{errorMessage}</p>{/if}

				{#if selectedTeacher}
					<button class="btn-primary w-full" disabled={isSubmitting || pin.length !== PIN_LENGTH}
						>{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button
					>
				{/if}
			</form>
			<p class="mt-4 text-center text-[14px] text-ink-faint">ลืม PIN? ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</p>
		</div>

		<p class="mt-4 text-center">
			<a href="/admin" class="text-[14px] text-ink-faint hover:text-ink-soft">เข้าสู่ระบบผู้ดูแล</a>
		</p>
	</div>
</div>
