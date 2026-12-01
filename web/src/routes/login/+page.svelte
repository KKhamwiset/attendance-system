<script lang="ts">
	import { goto } from '$app/navigation';
	import { app, PIN_LENGTH, type Teacher } from '#lib/store.svelte.js';
	import { School, LoaderCircle, Search, X } from '@lucide/svelte';

	// Remember who signed in last on this device so the name is preselected next time.
	const LAST_KEY = 'last-teacher';
	const lastId = (() => {
		try {
			return localStorage.getItem(LAST_KEY);
		} catch {
			return null;
		}
	})();

	let mode = $state<'teacher' | 'admin'>('teacher');
	let busy = $state(false);
	let error = $state('');

	// ----- teacher: name + PIN -----
	let picked = $state<Teacher | undefined>(app.teacher(lastId));
	let q = $state('');
	let pin = $state('');
	let pinEl = $state<HTMLInputElement>();
	const matches = $derived(app.teachers.filter((t) => !q.trim() || t.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8));

	function pick(t: Teacher) {
		picked = t;
		q = '';
		pin = '';
		error = '';
		queueMicrotask(() => pinEl?.focus());
	}
	function onPinInput() {
		pin = pin.replace(/\D/g, '').slice(0, PIN_LENGTH);
		if (pin.length === PIN_LENGTH && !busy) submitPin();
	}
	async function submitPin(e?: SubmitEvent) {
		e?.preventDefault();
		if (!picked || pin.length !== PIN_LENGTH) return;
		busy = true;
		error = '';
		try {
			await app.loginPin(picked.id, pin);
			try {
				localStorage.setItem(LAST_KEY, picked.id);
			} catch {}
			app.toast(`ยินดีต้อนรับ ครู${app.user?.name}`);
			goto('/teacher');
		} catch (err) {
			error = (err as Error).message;
			pin = '';
			pinEl?.focus();
		} finally {
			busy = false;
		}
	}

	// ----- admin: email + password -----
	let email = $state('');
	let password = $state('');
	async function submitAdmin(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await app.login(email, password);
			goto('/admin/rooms');
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
	function switchMode(m: 'teacher' | 'admin') {
		mode = m;
		error = '';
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
			{#if mode === 'teacher'}
				<h1 class="text-[22px] font-semibold">เข้าสู่ระบบครู</h1>
				<p class="mt-1 text-[13px] text-slate-500">เลือกชื่อแล้วใส่ PIN {PIN_LENGTH} หลัก — เครื่องนี้จะจำไว้ ไม่ต้องใส่ใหม่ทุกครั้ง</p>

				<form class="mt-6 space-y-4" onsubmit={submitPin}>
					<div>
						<p class="label">ชื่อครู</p>
						{#if picked}
							<div class="flex h-11 items-center justify-between rounded-lg border border-brand-200 bg-brand-50 px-3">
								<span class="text-[14px] font-medium text-brand-900">{picked.name}</span>
								<button type="button" class="flex items-center gap-1 text-[12px] text-slate-500 hover:text-slate-800" onclick={() => (picked = undefined)}>
									<X size={14} />เปลี่ยน
								</button>
							</div>
						{:else}
							<div class="relative">
								<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
								<!-- svelte-ignore a11y_autofocus -->
								<input class="input h-11 pl-9" placeholder="พิมพ์ชื่อเพื่อค้นหา" aria-label="ค้นหาชื่อครู" bind:value={q} autofocus />
							</div>
							<ul class="mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line" aria-label="รายชื่อครู">
								{#each matches as t (t.id)}
									<li><button type="button" class="w-full px-3 py-2.5 text-left text-[14px] text-slate-800 hover:bg-slate-50" onclick={() => pick(t)}>{t.name}</button></li>
								{:else}
									<li class="px-3 py-4 text-center text-[13px] text-slate-500">ไม่พบชื่อ “{q}”</li>
								{/each}
							</ul>
						{/if}
					</div>

					{#if picked}
						<div>
							<label class="label" for="pin">PIN</label>
							<input
								id="pin"
								bind:this={pinEl}
								class="input mono h-12 text-center text-[22px] tracking-[0.5em]"
								type="password"
								inputmode="numeric"
								autocomplete="off"
								maxlength={PIN_LENGTH}
								placeholder="••••"
								bind:value={pin}
								oninput={onPinInput}
							/>
						</div>
					{/if}

					{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">{error}</p>{/if}

					{#if picked}
						<button class="btn-primary h-10 w-full" disabled={busy || pin.length !== PIN_LENGTH}>{#if busy}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button>
					{/if}
				</form>
				<p class="mt-4 text-center text-[12px] text-slate-500">ลืม PIN? ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</p>
			{:else}
				<h1 class="text-[22px] font-semibold">ผู้ดูแลระบบ</h1>
				<p class="mt-1 text-[13px] text-slate-500">เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน</p>
				<form class="mt-6 space-y-4" onsubmit={submitAdmin}>
					<div>
						<label class="label" for="email">อีเมล</label>
						<input id="email" class="input" type="email" autocomplete="username" required bind:value={email} />
					</div>
					<div>
						<label class="label" for="pw">รหัสผ่าน</label>
						<input id="pw" class="input" type="password" autocomplete="current-password" required bind:value={password} />
					</div>
					{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">{error}</p>{/if}
					<button class="btn-primary h-10 w-full" disabled={busy}>{#if busy}<LoaderCircle size={15} class="animate-spin" />{/if}เข้าสู่ระบบ</button>
				</form>
			{/if}
		</div>

		<p class="mt-4 text-center">
			{#if mode === 'teacher'}
				<button class="text-[12px] text-slate-400 hover:text-slate-700" onclick={() => switchMode('admin')}>เข้าสู่ระบบผู้ดูแล</button>
			{:else}
				<button class="text-[12px] text-slate-500 hover:text-slate-800" onclick={() => switchMode('teacher')}>← กลับไปหน้าครู</button>
			{/if}
		</p>
	</div>
</div>
