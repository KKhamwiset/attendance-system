<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import LoginBackdrop from '#lib/components/auth/LoginBackdrop.svelte';
	import type { LayoutProps } from './$types';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import SchoolBrand from '#lib/components/ui/SchoolBrand.svelte';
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
		<title>เข้าสู่ระบบผู้ดูแล · ระบบ IT บริหารสถานศึกษา</title>
	{/if}
</svelte:head>

{#if authStore.role === 'admin'}
	{@render children()}
{:else}
	<div class="sheet-page">
		<LoginBackdrop />
		<!-- one card holds the school, the form and the way out -->
		<div class="card lift relative z-10 w-full max-w-sm overflow-hidden">
			<a href="/" class="flex items-center gap-3.5 border-b border-line bg-page px-6 py-5">
				<SchoolBrand variant="light" size="lg" />
			</a>

			<div class="p-6">
				<h1 class="text-display font-semibold">เข้าสู่ระบบผู้ดูแล</h1>
				<p class="mt-1 text-body text-ink-faint">กรุณาเข้าสู่ระบบด้วยอีเมลและรหัสผ่านผู้ดูแลระบบ</p>

				{#if authStore.role === 'teacher'}
					<p class="mt-4 rounded-lg bg-mark-50 px-3 py-2 text-small text-mark-700">
						ขณะนี้เข้าสู่ระบบในชื่อครู {authStore.currentTeacher.name} — กรอกบัญชีผู้ดูแลเพื่อสลับสิทธิ์
					</p>
				{/if}

				<form class="mt-6 space-y-4" onsubmit={submitAdminSignIn}>
					<div>
						<Label  for="admin-email">อีเมล</Label>
						<!-- svelte-ignore a11y_autofocus -->
						<Input id="admin-email" type="email" autocomplete="username" required autofocus bind:value={email} />
					</div>
					<div>
						<Label  for="admin-password">รหัสผ่าน</Label>
						<Input id="admin-password" type="password" autocomplete="current-password" required bind:value={password} />
					</div>
					{#if errorMessage}
						<Alert>{errorMessage}</Alert>
					{/if}
					<Button type="submit" class="w-full" disabled={isSubmitting}>
						{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ
					</Button>
				</form>
			</div>

			<div class="flex items-center justify-between border-t border-line px-6 text-small text-ink-faint">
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
