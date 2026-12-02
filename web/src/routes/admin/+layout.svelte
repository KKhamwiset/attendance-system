<script lang="ts">
	import LoginBackdrop from '#lib/components/LoginBackdrop.svelte';
	import type { LayoutProps } from './$types';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import SchoolBrand from '#lib/components/SchoolBrand.svelte';
	import { LoaderCircle, ArrowLeft } from '@lucide/svelte';

	let { children }: LayoutProps = $props();

	let email = $state('');
	let password = $state('');
	let isSubmitting = $state(false);
	let errorMessage = $state('');

	async function submitAdminSignIn(event: SubmitEvent) {
		event.preventDefault();
		if (isSubmitting) {
			return;
		}
		isSubmitting = true;
		errorMessage = '';
		try {
			await authStore.loginAdmin(email, password);
			email = '';
			password = '';
			toastStore.show('เข้าสู่ระบบผู้ดูแลแล้ว');
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isSubmitting = false;
		}
	}
</script>

<svelte:head>
	{#if authStore.role !== 'admin'}
		<title>เข้าสู่ระบบผู้ดูแล · ระบบเช็คชื่อนักเรียน</title>
	{/if}
</svelte:head>

{#if authStore.role === 'admin'}
	{@render children()}
{:else}
	<div class="sheet-page">
		<LoginBackdrop />
		<div class="relative z-10 w-full max-w-sm">
			<a href="/" class="mb-8 inline-flex max-w-full items-center gap-3">
				<SchoolBrand variant="light" />
			</a>

			<div class="card lift p-6">
				<h1 class="text-[26px] font-semibold">เข้าสู่ระบบผู้ดูแล</h1>
				<p class="mt-1 text-[15px] text-ink-faint">กรุณาเข้าสู่ระบบด้วยอีเมลและรหัสผ่านผู้ดูแลระบบ</p>

				{#if authStore.role === 'teacher'}
					<p class="mt-4 rounded-lg bg-mark-50 px-3 py-2 text-[14px] text-mark-700">
						ขณะนี้เข้าสู่ระบบในชื่อครู{authStore.currentTeacher.name} — กรอกบัญชีผู้ดูแลเพื่อสลับสิทธิ์
					</p>
				{/if}

				<form class="mt-6 space-y-4" onsubmit={submitAdminSignIn}>
					<div>
						<label class="label" for="admin-email">อีเมล</label>
						<!-- svelte-ignore a11y_autofocus -->
						<input id="admin-email" class="input" type="email" autocomplete="username" required autofocus bind:value={email} />
					</div>
					<div>
						<label class="label" for="admin-password">รหัสผ่าน</label>
						<input id="admin-password" class="input" type="password" autocomplete="current-password" required bind:value={password} />
					</div>
					{#if errorMessage}
						<p class="rounded-lg bg-absent-50 px-3 py-2 text-[15px] text-absent-ink" role="alert">{errorMessage}</p>
					{/if}
					<button class="btn-primary w-full" disabled={isSubmitting}>
						{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ
					</button>
				</form>
			</div>

			<div class="mt-2 flex items-center justify-between text-[14px] text-ink-faint">
				<a href={authStore.role === 'teacher' ? '/teacher' : '/'} class="inline-flex h-11 items-center gap-1 hover:text-ink">
					<ArrowLeft size={14} />{authStore.role === 'teacher' ? 'กลับหน้าครู' : 'กลับหน้าแรก'}
				</a>
				{#if authStore.role !== 'teacher'}
					<a href="/login" class="inline-flex h-11 items-center hover:text-ink">เข้าสู่ระบบครู</a>
				{/if}
			</div>
		</div>
	</div>
{/if}
