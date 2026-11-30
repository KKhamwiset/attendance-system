<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { app, thaiDate, TODAY } from '#lib/store.svelte.js';
	import {
		CalendarDays,
		LayoutDashboard,
		ClipboardCheck,
		Users,
		Building2,
		GraduationCap,
		School,
		LogIn,
		CircleCheck,
		CircleAlert,
		Menu,
		LogOut,
		LoaderCircle
	} from '@lucide/svelte';
	import { onMount } from 'svelte';

	let { children }: LayoutProps = $props();
	let mobileNav = $state(false);

	const nav = $derived.by(() => {
		const groups: { title: string; items: { href: string; label: string; icon: any }[] }[] = [
			{ title: 'ทั่วไป', items: [{ href: '/', label: 'ตารางเรียน', icon: CalendarDays }] }
		];
		if (app.role === 'teacher')
			groups.push({
				title: 'ครูผู้สอน',
				items: [
					{ href: '/teacher', label: 'แดชบอร์ด', icon: LayoutDashboard },
					{ href: '/teacher/attendance', label: 'เช็คชื่อ', icon: ClipboardCheck },
					{ href: '/teacher/classes', label: 'ห้องเรียนที่รับผิดชอบ', icon: Users }
				]
			});
		if (app.role === 'admin')
			groups.push({
				title: 'ผู้ดูแลระบบ',
				items: [
					{ href: '/admin', label: 'ภาพรวม', icon: LayoutDashboard },
					{ href: '/admin/rooms', label: 'จัดการห้องเรียน', icon: Building2 },
					{ href: '/admin/teachers', label: 'จัดการครู', icon: GraduationCap }
				]
			});
		return groups;
	});

	const active = (href: string) =>
		href === '/' || href === '/teacher' || href === '/admin'
			? page.url.pathname === href
			: page.url.pathname.startsWith(href);

	onMount(() => app.init());

	async function logout() {
		await app.logout();
		app.toast('ออกจากระบบแล้ว');
		goto('/');
	}

	const isLogin = $derived(page.url.pathname === '/login');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if !app.ready}
	<div class="flex min-h-screen items-center justify-center gap-2 text-sm text-slate-500">
		<LoaderCircle size={18} class="animate-spin" />กำลังโหลดข้อมูล…
	</div>
{:else if isLogin}
	{@render children()}
{:else}
	<div class="flex min-h-screen">
		<!-- Sidebar -->
		<aside
			class="fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-brand-900 text-slate-300 transition-transform lg:translate-x-0 {mobileNav
				? 'translate-x-0'
				: '-translate-x-full'}"
		>
			<div class="flex h-16 items-center gap-3 border-b border-white/10 px-5">
				<div class="flex size-9 items-center justify-center rounded-lg bg-brand-500 text-white"><School size={20} /></div>
				<div class="leading-tight">
					<p class="text-sm font-semibold text-white">ระบบเช็คชื่อนักเรียน</p>
					<p class="text-xs text-slate-400">โรงเรียนตัวอย่างวิทยา</p>
				</div>
			</div>
			<nav class="flex-1 space-y-6 overflow-y-auto px-3 py-5">
				{#each nav as g}
					<div>
						<p class="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{g.title}</p>
						<ul class="space-y-0.5">
							{#each g.items as it}
								<li>
									<a
										href={it.href}
										onclick={() => (mobileNav = false)}
										class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors {active(it.href)
											? 'bg-white/10 font-medium text-white'
											: 'hover:bg-white/5 hover:text-white'}"
									>
										<it.icon size={18} />
										{it.label}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</nav>
			<div class="border-t border-white/10 p-3">
				{#if app.user}
					<button onclick={logout} class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-white">
						<LogOut size={18} />ออกจากระบบ
					</button>
				{:else}
					<a href="/login" class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5 hover:text-white">
						<LogIn size={18} />เข้าสู่ระบบ
					</a>
				{/if}
			</div>
		</aside>
		{#if mobileNav}
			<button class="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" aria-label="ปิดเมนู" onclick={() => (mobileNav = false)}></button>
		{/if}

		<!-- Main -->
		<div class="flex min-w-0 flex-1 flex-col lg:pl-64">
			<header class="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-8">
				<div class="flex items-center gap-3">
					<button class="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden" onclick={() => (mobileNav = true)} aria-label="เมนู">
						<Menu size={20} />
					</button>
					<p class="hidden text-sm text-slate-500 sm:block">{thaiDate(TODAY)}</p>
				</div>
				{#if app.role === 'guest'}
					<a href="/login" class="btn-ghost"><LogIn size={16} /> เข้าสู่ระบบสำหรับครู</a>
				{:else}
					<div class="flex items-center gap-3">
						<div class="text-right leading-tight">
							<p class="text-sm font-medium text-slate-900">{app.role === 'admin' ? 'ผู้ดูแลระบบ' : `ครู${app.me.name}`}</p>
							<p class="text-xs text-slate-500">{app.role === 'admin' ? app.user?.email : app.me.subject}</p>
						</div>
						<div class="flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
							{app.role === 'admin' ? 'A' : app.me.name.slice(0, 1)}
						</div>
					</div>
				{/if}
			</header>
			<main class="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
				{@render children()}
			</main>
		</div>
	</div>
{/if}

<!-- Toasts -->
<div class="fixed right-4 bottom-4 z-50 space-y-2">
	{#each app.toasts as t (t.id)}
		<div class="card flex items-center gap-2.5 px-4 py-3 text-sm shadow-lg">
			{#if t.tone === 'ok'}<CircleCheck size={18} class="text-emerald-600" />{:else}<CircleAlert size={18} class="text-rose-600" />{/if}
			{t.text}
		</div>
	{/each}
</div>
