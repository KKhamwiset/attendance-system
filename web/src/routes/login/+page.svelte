<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '#lib/store.svelte.js';
	import { School, LoaderCircle } from '@lucide/svelte';

	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await app.login(email, password);
			app.toast(`ยินดีต้อนรับ ${app.user?.name}`);
			goto(app.role === 'admin' ? '/admin/rooms' : '/teacher');
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<div class="flex min-h-screen items-center justify-center p-6">
	<div class="w-full max-w-sm">
		<div class="mb-8 flex items-center gap-2.5">
			<span class="flex size-9 items-center justify-center rounded-lg bg-brand-900 text-white"><School size={18} /></span>
			<span class="leading-tight">
				<span class="block font-display text-[16px] font-semibold text-brand-900">เช็คชื่อ</span>
				<span class="block text-[12px] text-slate-500">โรงเรียนตัวอย่างวิทยา</span>
			</span>
		</div>

		<div class="card p-6">
			<h1 class="text-[22px] font-semibold">เข้าสู่ระบบ</h1>
			<p class="mt-1 text-[13px] text-slate-500">สำหรับครูและผู้ดูแลระบบ</p>

			<form class="mt-6 space-y-4" onsubmit={submit}>
				<div>
					<label class="label" for="email">อีเมล</label>
					<input id="email" class="input" type="email" autocomplete="username" required bind:value={email} placeholder="name@school.ac.th" />
				</div>
				<div>
					<label class="label" for="pw">รหัสผ่าน</label>
					<input id="pw" class="input" type="password" autocomplete="current-password" required bind:value={password} placeholder="••••••••" />
				</div>
				{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">{error}</p>{/if}
				<button class="btn-primary h-10 w-full" disabled={busy}>{#if busy}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button>
			</form>
		</div>
	</div>
</div>
