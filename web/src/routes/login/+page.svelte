<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '#lib/store.svelte.js';
	import { School, CalendarDays, LoaderCircle } from '@lucide/svelte';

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
			goto(app.role === 'admin' ? '/admin' : '/teacher');
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<div class="grid min-h-screen lg:grid-cols-2">
	<div class="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-12 text-white lg:flex">
		<div class="flex items-center gap-3">
			<div class="flex size-10 items-center justify-center rounded-lg bg-brand-500"><School size={22} /></div>
			<span class="font-semibold">โรงเรียนตัวอย่างวิทยา</span>
		</div>
		<div>
			<h1 class="text-3xl leading-snug font-semibold">ระบบเช็คชื่อนักเรียน<br />และติดตามการเข้าเรียน</h1>
			<p class="mt-4 max-w-md text-slate-300">เช็คชื่อรายคาบได้ในไม่กี่วินาที ดูสรุปการมาเรียนของห้องที่รับผิดชอบ และจัดการรายชื่อนักเรียนได้ในที่เดียว</p>
		</div>
		<p class="text-xs text-slate-400">© 2026 โรงเรียนตัวอย่างวิทยา</p>
		<div class="absolute -right-24 -bottom-24 size-96 rounded-full bg-brand-500/20"></div>
		<div class="absolute top-24 -right-10 size-40 rounded-full bg-brand-500/10"></div>
	</div>

	<div class="flex items-center justify-center p-6">
		<div class="w-full max-w-sm">
			<h2 class="text-xl font-semibold text-slate-900">เข้าสู่ระบบ</h2>
			<p class="mt-1 text-sm text-slate-500">สำหรับครูและผู้ดูแลระบบ</p>

			<form class="mt-8 space-y-4" onsubmit={submit}>
				<div>
					<label class="label" for="email">อีเมล</label>
					<input id="email" class="input" type="email" autocomplete="username" required bind:value={email} placeholder="name@school.ac.th" />
				</div>
				<div>
					<label class="label" for="pw">รหัสผ่าน</label>
					<input id="pw" class="input" type="password" autocomplete="current-password" required bind:value={password} placeholder="••••••••" />
				</div>
				{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>{/if}
				<button class="btn-primary w-full py-2.5" disabled={busy}>{#if busy}<LoaderCircle size={16} class="animate-spin" />{/if}เข้าสู่ระบบ</button>
			</form>

			<div class="my-6 flex items-center gap-3 text-xs text-slate-400"><div class="h-px flex-1 bg-slate-200"></div>หรือ<div class="h-px flex-1 bg-slate-200"></div></div>
			<a href="/" class="btn-ghost w-full py-2.5"><CalendarDays size={16} /> ดูตารางเรียนโดยไม่เข้าสู่ระบบ</a
			>
		</div>
	</div>
</div>
