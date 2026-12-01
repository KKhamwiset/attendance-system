<script lang="ts">
	import { goto } from '$app/navigation';
	import { app, to, DEMO, PERIODS } from '#lib/store.svelte.js';
	import { School, CalendarDays, LoaderCircle } from '@lucide/svelte';

	let email = $state('');
	let password = $state('');
	let busy = $state(false);
	let error = $state('');

	async function quick(kind: 'teacher' | 'admin') {
		const { DEMO_ACCOUNTS } = await import('#lib/demo-api.js');
		({ email, password } = DEMO_ACCOUNTS[kind]);
		await submit();
	}
	async function reset() {
		const { resetDemo } = await import('#lib/demo-api.js');
		resetDemo();
		await app.logout();
		app.toast('รีเซ็ตข้อมูลตัวอย่างแล้ว');
	}

	async function submit(e?: SubmitEvent) {
		e?.preventDefault();
		busy = true;
		error = '';
		try {
			await app.login(email, password);
			app.toast(`ยินดีต้อนรับ ${app.user?.name}`);
			goto(to(app.role === 'admin' ? '/admin' : '/teacher'));
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<div class="grid min-h-screen lg:grid-cols-2">
	<!-- Register-sheet panel: ruled lines + a marigold margin rule, listing the real school periods. -->
	<div
		class="relative hidden flex-col justify-between overflow-hidden bg-brand-900 py-12 pr-12 pl-20 text-white lg:flex"
		style="background-image: repeating-linear-gradient(to bottom, transparent 0 39px, rgb(255 255 255 / 0.06) 39px 40px);"
	>
		<span class="absolute inset-y-0 left-12 w-px bg-mark-400/60"></span>
		<div class="flex items-center gap-2.5">
			<span class="flex size-8 items-center justify-center rounded-lg bg-white text-brand-900"><School size={17} /></span>
			<span class="font-display font-semibold">โรงเรียนตัวอย่างวิทยา</span>
		</div>
		<div class="max-w-md">
			<h1 class="text-[34px] leading-[1.25] font-semibold text-white">ระบบเช็คชื่อนักเรียน<br />และติดตามการเข้าเรียน</h1>
			<p class="mt-4 text-[14px] leading-relaxed text-slate-300">เช็คชื่อรายคาบ ดูสรุปการมาเรียนของห้องที่รับผิดชอบ และจัดการรายชื่อนักเรียนได้ในที่เดียว</p>
			<ol class="mt-10 grid grid-cols-[auto_1fr] gap-x-6 text-[13px]">
				{#each PERIODS as p}
					<li class="contents">
						<span class="font-mono leading-10 text-slate-400">{p.start}–{p.end}</span>
						<span class="leading-10 text-slate-200">คาบ {p.no}{#if p.no === 4}<span class="ml-3 text-mark-400">พักกลางวัน 12:00–13:00</span>{/if}</span>
					</li>
				{/each}
			</ol>
		</div>
		<p class="text-[12px] text-slate-400">© 2026 โรงเรียนตัวอย่างวิทยา</p>
	</div>

	<div class="flex items-center justify-center bg-white p-6">
		<div class="w-full max-w-sm">
			<h2 class="text-[24px] font-semibold">เข้าสู่ระบบ</h2>
			<p class="mt-1 text-[13px] text-slate-500">สำหรับครูและผู้ดูแลระบบ</p>

			<form class="mt-8 space-y-4" onsubmit={submit}>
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

			<div class="my-6 flex items-center gap-3 text-[12px] text-slate-400"><div class="h-px flex-1 bg-line"></div>หรือ<div class="h-px flex-1 bg-line"></div></div>
			<a href={to(`/`)} class="btn-ghost h-10 w-full"><CalendarDays size={15} />ดูตารางเรียนโดยไม่เข้าสู่ระบบ</a>

			{#if DEMO}
				<div class="mt-6 rounded-xl border border-mark-400/40 bg-mark-50 p-4">
					<p class="text-[13px] font-semibold text-mark-700">โหมดทดลอง</p>
					<p class="mt-1 text-[12px] text-slate-600">ข้อมูลทั้งหมดเป็นตัวอย่างและเก็บไว้ในเบราว์เซอร์นี้เท่านั้น เลือกบัญชีเพื่อเข้าใช้ได้ทันที</p>
					<div class="mt-3 grid grid-cols-2 gap-2">
						<button type="button" class="btn-ghost" disabled={busy} onclick={() => quick('teacher')}>เข้าเป็นครูสมศรี</button>
						<button type="button" class="btn-ghost" disabled={busy} onclick={() => quick('admin')}>เข้าเป็นแอดมิน</button>
					</div>
					<button type="button" class="mt-3 text-[12px] text-slate-500 underline hover:text-slate-700" onclick={reset}>รีเซ็ตข้อมูลตัวอย่าง</button>
				</div>
			{/if}
		</div>
	</div>
</div>
