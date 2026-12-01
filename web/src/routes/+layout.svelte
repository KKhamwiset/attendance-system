<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { app, formatThaiDate, TODAY } from '#lib/store.svelte.js';
	import {
		ClipboardCheck,
		Users,
		Building2,
		GraduationCap,
		BookOpen,
		FileSpreadsheet,
		FileSearch,
		School,
		LogIn,
		CircleCheck,
		CircleAlert,
		Menu,
		LogOut,
		LoaderCircle
	} from '@lucide/svelte';
	import { onMount } from 'svelte';
	import ChangePinModal from '#lib/components/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/ChangePasswordModal.svelte';

	let { children }: LayoutProps = $props();
	let isMobileNavOpen = $state(false);
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	type NavItem = { href: string; label: string; icon: Component<any> };
	const navGroups = $derived.by(() => {
		const groups: { title: string; items: NavItem[] }[] = [
			{ title: 'ทั่วไป', items: [{ href: '/', label: 'รายงานการเช็คชื่อ', icon: FileSearch }] }
		];
		if (app.role === 'teacher')
			groups.push({
				title: 'ครูผู้สอน',
				items: [
					{ href: '/teacher', label: 'เช็คชื่อ', icon: ClipboardCheck },
					{ href: '/teacher/classes', label: 'ห้องเรียนที่รับผิดชอบ', icon: Users }
				]
			});
		if (app.role === 'admin')
			groups.push({
				title: 'ผู้ดูแลระบบ',
				items: [
					{ href: '/admin/rooms', label: 'จัดการห้องเรียน', icon: Building2 },
					{ href: '/admin/teachers', label: 'จัดการครู', icon: GraduationCap },
					{ href: '/admin/subjects', label: 'จัดการรายวิชา', icon: BookOpen },
					{ href: '/admin/import', label: 'นำเข้าจาก Excel', icon: FileSpreadsheet }
				]
			});
		return groups;
	});

	const isActive = (href: string) => {
		const routeId = page.route.id ?? '';
		if (href === '/') return routeId === '/' || routeId.startsWith('/report');
		if (href === '/teacher') return routeId === '/teacher' || routeId === '/teacher/attendance';
		return routeId.startsWith(href);
	};

	onMount(() => app.initialize());

	async function handleLogout() {
		await app.logout();
		app.showToast('ออกจากระบบแล้ว');
		goto('/');
	}

	const isLoginPage = $derived(page.route.id === '/login');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if !app.isReady}
	<div class="flex min-h-screen items-center justify-center gap-2 text-[13px] text-slate-500">
		<LoaderCircle size={18} class="animate-spin" />กำลังโหลดข้อมูล…
	</div>
{:else if isLoginPage}
	{@render children()}
{:else if app.role === 'guest'}
	<!-- Visitors: public reports only, so a simple top bar instead of the sidebar -->
	<div class="flex min-h-screen flex-col">
		<header class="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
			<div class="mx-auto flex h-16 w-full max-w-[1100px] items-center justify-between gap-4 px-4 sm:px-8">
				<a href="/" class="flex items-center gap-2.5">
					<span class="flex size-8 items-center justify-center rounded-lg bg-brand-900 text-white"><School size={17} /></span>
					<span class="leading-tight">
						<span class="block font-display text-[15px] font-semibold text-brand-900">เช็คชื่อ</span>
						<span class="block text-[11px] text-slate-500">โรงเรียนตัวอย่างวิทยา</span>
					</span>
				</a>
				<a href="/login" class="btn-ghost"><LogIn size={15} /><span class="hidden sm:inline">เข้าสู่ระบบสำหรับครู</span><span class="sm:hidden">ครู</span></a>
			</div>
		</header>
		<main class="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-8">
			{@render children()}
		</main>
	</div>
{:else}
	<div class="flex min-h-screen">
		<!-- Sidebar -->
		<aside
			class="fixed inset-y-0 left-0 z-30 flex w-60 flex-col border-r border-line bg-white transition-transform lg:translate-x-0 {isMobileNavOpen
				? 'translate-x-0 shadow-xl'
				: '-translate-x-full'}"
		>
			<a href="/" class="flex h-16 items-center gap-2.5 px-5">
				<span class="flex size-8 items-center justify-center rounded-lg bg-brand-900 text-white"><School size={17} /></span>
				<span class="leading-tight">
					<span class="block font-display text-[15px] font-semibold text-brand-900">เช็คชื่อ</span>
					<span class="block text-[11px] text-slate-500">โรงเรียนตัวอย่างวิทยา</span>
				</span>
			</a>
			<nav class="flex-1 space-y-5 overflow-y-auto px-3 pt-2 pb-5" aria-label="เมนูหลัก">
				{#each navGroups as navGroup}
					<div>
						<p class="mb-1 px-3 text-[11px] font-medium text-slate-400">{navGroup.title}</p>
						<ul class="space-y-px">
							{#each navGroup.items as navItem}
								<li>
									<a
										href={navItem.href}
										onclick={() => (isMobileNavOpen = false)}
										aria-current={isActive(navItem.href) ? 'page' : undefined}
										class="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] transition-colors {isActive(navItem.href)
											? 'bg-brand-50 font-medium text-brand-900'
											: 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}"
									>
										<navItem.icon
											size={17}
											strokeWidth={isActive(navItem.href) ? 2.2 : 1.8}
											class={isActive(navItem.href) ? 'text-brand-600' : 'text-slate-400'}
										/>
										{navItem.label}
									</a>
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</nav>
			<div class="border-t border-line p-3">
				{#if app.user}
					<div class="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
						<span
							class="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 font-display text-[13px] font-semibold text-brand-700"
						>
							{app.role === 'admin' ? 'A' : app.currentTeacher.name.slice(0, 1)}
						</span>
						<span class="min-w-0 flex-1 leading-tight">
							<span class="block truncate text-[13px] font-medium text-slate-800"
								>{app.role === 'admin' ? 'ผู้ดูแลระบบ' : `ครู${app.currentTeacher.name}`}</span
							>
							{#if app.role === 'teacher'}
								<button class="block text-[11px] text-slate-500 hover:text-brand-700 hover:underline" onclick={() => (isChangePinOpen = true)}
									>เปลี่ยน PIN</button
								>
							{:else}
								<button
									class="block max-w-full truncate text-left text-[11px] text-slate-500 hover:text-brand-700 hover:underline"
									onclick={() => (isChangePasswordOpen = true)}>เปลี่ยนรหัสผ่าน</button
								>
							{/if}
						</span>
						<button
							onclick={handleLogout}
							class="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
							aria-label="ออกจากระบบ"
							title="ออกจากระบบ"
						>
							<LogOut size={16} />
						</button>
					</div>
				{:else}
					<a href="/login" class="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] text-slate-600 hover:bg-slate-50 hover:text-slate-900">
						<LogIn size={17} class="text-slate-400" />เข้าสู่ระบบ
					</a>
				{/if}
			</div>
		</aside>
		{#if app.role === 'teacher'}<ChangePinModal bind:open={isChangePinOpen} />{/if}
		{#if app.role === 'admin'}<ChangePasswordModal bind:open={isChangePasswordOpen} />{/if}
		{#if isMobileNavOpen}
			<button class="fixed inset-0 z-20 bg-brand-900/30 lg:hidden" aria-label="ปิดเมนู" onclick={() => (isMobileNavOpen = false)}></button>
		{/if}

		<!-- Main -->
		<div class="flex min-w-0 flex-1 flex-col lg:pl-60">
			<header class="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-line bg-page/85 px-4 backdrop-blur sm:px-8">
				<div class="flex items-center gap-3">
					<button class="rounded-md p-1.5 text-slate-500 hover:bg-white lg:hidden" onclick={() => (isMobileNavOpen = true)} aria-label="เมนู">
						<Menu size={20} />
					</button>
					<p class="flex items-center gap-2 text-[13px] text-slate-500">
						<span class="size-1.5 rounded-full bg-mark-400"></span>{formatThaiDate(TODAY)}
					</p>
				</div>
			</header>
			<main class="mx-auto w-full max-w-[1240px] flex-1 px-4 py-8 sm:px-8">
				{@render children()}
			</main>
		</div>
	</div>
{/if}

<!-- Toasts -->
<div class="fixed right-4 bottom-4 z-50 space-y-2" aria-live="polite">
	{#each app.toasts as toast (toast.id)}
		<div class="flex items-center gap-2.5 rounded-lg bg-brand-900 px-4 py-3 text-[13px] text-white shadow-lg">
			{#if toast.kind === 'success'}<CircleCheck size={17} class="text-emerald-300" />{:else}<CircleAlert size={17} class="text-rose-300" />{/if}
			{toast.message}
		</div>
	{/each}
</div>
