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
		LayoutDashboard,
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
		ChevronDown,
		LogOut,
		Clock
	} from '@lucide/svelte';
	import { onMount } from 'svelte';
	import PageSkeleton, { getSkeletonVariant } from '#lib/components/PageSkeleton.svelte';
	import ChangePinModal from '#lib/components/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/ChangePasswordModal.svelte';
	import Modal from '#lib/components/Modal.svelte';

	let { children }: LayoutProps = $props();
	let isMobileNavOpen = $state(false);
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);
	let isLogoutModalOpen = $state(false);
	let isLoggingOut = $state(false);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	/** `alertCount` shows a red badge (needs attention); `count` a quiet one. */
	type NavItem = { href: string; label: string; icon: Component<any>; count?: number; alertCount?: number };
	const navGroups = $derived.by(() => {
		const groups: { title: string; items: NavItem[] }[] = [];
		if (app.role === 'teacher')
			groups.push({
				title: 'ครูผู้สอน',
				items: [
					{ href: '/teacher', label: 'เช็คชื่อ', icon: ClipboardCheck },
					{
						href: '/teacher/classes',
						label: 'ห้องที่รับผิดชอบ',
						icon: Users,
						count: app.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(app.currentTeacherId)).length
					}
				]
			});
		if (app.role === 'admin')
			groups.push({
				title: 'ผู้ดูแลระบบ',
				items: [
					{ href: '/admin', label: 'ภาพรวม', icon: LayoutDashboard },
					{ href: '/admin/rooms', label: 'ห้องเรียน', icon: Building2, count: app.classrooms.length },
					{
						href: '/admin/teachers',
						label: 'ครู',
						icon: GraduationCap,
						alertCount: app.teachers.filter((teacher) => !teacher.hasPin || teacher.locked).length
					},
					{ href: '/admin/subjects', label: 'รายวิชา', icon: BookOpen, count: app.subjects.length },
					{ href: '/admin/periods', label: 'คาบเรียน', icon: Clock, count: app.periods.length },
					{ href: '/admin/import', label: 'นำเข้าจาก Excel', icon: FileSpreadsheet }
				]
			});
		groups.push({ title: 'รายงาน', items: [{ href: '/', label: 'รายงานการเช็คชื่อ', icon: FileSearch }] });
		return groups;
	});
	let collapsedGroupTitles = $state<string[]>([]);
	const toggleGroup = (title: string) =>
		(collapsedGroupTitles = collapsedGroupTitles.includes(title)
			? collapsedGroupTitles.filter((collapsed) => collapsed !== title)
			: [...collapsedGroupTitles, title]);

	const isActive = (href: string) => {
		const routeId = page.route.id ?? '';
		if (href === '/') return routeId === '/' || routeId.startsWith('/report');
		if (href === '/teacher') return routeId === '/teacher' || routeId === '/teacher/attendance';
		if (href === '/admin') return routeId === '/admin';
		return routeId.startsWith(href);
	};

	onMount(() => app.initialize());

	async function confirmLogout() {
		if (isLoggingOut) return;
		isLoggingOut = true;
		try {
			await app.logout();
			isLogoutModalOpen = false;
			isMobileNavOpen = false;
			app.showToast('ออกจากระบบแล้ว');
			goto('/');
		} finally {
			isLoggingOut = false;
		}
	}

	const isLoginPage = $derived(page.route.id === '/login');
	const isAdminLoginGate = $derived((page.route.id ?? '').startsWith('/admin') && app.role !== 'admin');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#if !app.isReady}
	<!-- First load: the shell's own shape (sidebar when a sign-in is saved, top bar for visitors) with the page's skeleton -->
	{#if isLoginPage}
		<div class="flex min-h-screen items-center justify-center px-4">
			<div class="card w-full max-w-md space-y-4 p-6" aria-busy="true">
				<div class="skeleton h-7 w-48"></div>
				<div class="skeleton h-4 w-full"></div>
				{#each { length: 4 } as _}<div class="skeleton h-11 rounded-lg"></div>{/each}
			</div>
		</div>
	{:else if app.token}
		<div class="flex min-h-screen">
			<aside class="fixed inset-y-0 left-0 hidden w-[272px] flex-col gap-3 bg-rail px-4 pt-4 lg:flex" aria-hidden="true">
				<div class="mb-4 flex h-14 items-center gap-3 px-2">
					<span class="size-10 rounded-xl bg-white/15"></span><span class="h-5 w-28 rounded bg-white/15"></span>
				</div>
				{#each { length: 6 } as _}<div class="h-12 rounded-lg bg-white/[0.07]"></div>{/each}
			</aside>
			<div class="flex min-w-0 flex-1 flex-col lg:pl-[272px]">
				<div class="h-16 border-b border-line bg-white/95"></div>
				<main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-8"><PageSkeleton variant={getSkeletonVariant(page.route.id)} /></main>
			</div>
		</div>
	{:else}
		<div class="flex min-h-screen flex-col">
			<div class="h-[72px] border-b border-line bg-white/90"></div>
			<main class="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-8"><PageSkeleton variant={getSkeletonVariant(page.route.id)} /></main>
		</div>
	{/if}
{:else if isLoginPage || isAdminLoginGate}
	{@render children()}
{:else if app.role === 'guest'}
	<!-- Visitors: public reports only, so a simple top bar instead of the sidebar -->
	<div class="flex min-h-screen flex-col">
		<header class="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
			<div class="mx-auto flex h-[72px] w-full max-w-[1100px] items-center justify-between gap-4 px-4 sm:px-8">
				<a href="/" class="flex items-center gap-3">
					<span class="flex size-10 items-center justify-center rounded-xl bg-rail text-mark-400"><School size={21} /></span>
					<span class="leading-tight">
						<span class="block font-display text-[19px] font-semibold text-ink">เช็คชื่อ</span>
						<span class="block text-[14px] text-ink-faint">โรงเรียนตัวอย่างวิทยา</span>
					</span>
				</a>
				<a href="/login" class="btn-ghost"><LogIn size={15} /><span class="hidden sm:inline">เข้าสู่ระบบสำหรับครู</span><span class="sm:hidden">ครู</span></a>
			</div>
		</header>
		<main class="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-8">
			{#key page.url.pathname}<div class="reveal">{@render children()}</div>{/key}
		</main>
	</div>
{:else}
	<div class="flex min-h-screen">
		<!-- Dark rail: grouped nav, amber active pill, count badges -->
		<aside
			class="fixed inset-y-0 left-0 z-30 flex w-[272px] flex-col bg-rail text-rail-text transition-transform lg:translate-x-0 {isMobileNavOpen
				? 'translate-x-0 shadow-2xl'
				: '-translate-x-full'}"
		>
			<a href="/" class="flex h-[72px] items-center gap-3 px-6">
				<span class="flex size-10 items-center justify-center rounded-xl bg-mark-400 text-ink"><School size={21} /></span>
				<span class="leading-tight">
					<span class="block font-display text-[19px] font-semibold text-white">เช็คชื่อ</span>
					<span class="block text-[13px] text-rail-muted">โรงเรียนตัวอย่างวิทยา</span>
				</span>
			</a>
			<nav class="flex-1 space-y-4 overflow-y-auto px-4 pt-3 pb-6" aria-label="เมนูหลัก">
				{#each navGroups as navGroup}
					{@const isCollapsed = collapsedGroupTitles.includes(navGroup.title)}
					<div>
						<button
							class="mb-1 flex h-9 w-full items-center gap-2 rounded-md px-2 text-[14px] font-medium tracking-wide text-rail-muted hover:text-rail-text"
							aria-expanded={!isCollapsed}
							onclick={() => toggleGroup(navGroup.title)}
						>
							<ChevronDown size={16} class="transition-transform {isCollapsed ? '-rotate-90' : ''}" />{navGroup.title}
						</button>
						{#if !isCollapsed}
							<ul class="space-y-1">
								{#each navGroup.items as navItem}
									{@const isCurrent = isActive(navItem.href)}
									<li>
										<a
											href={navItem.href}
											onclick={() => (isMobileNavOpen = false)}
											aria-current={isCurrent ? 'page' : undefined}
											class="flex h-12 items-center gap-3 rounded-lg px-3 text-[16px] transition-colors {isCurrent
												? 'bg-mark-400 font-semibold text-ink'
												: 'text-rail-text hover:bg-rail-hover'}"
										>
											<navItem.icon size={20} strokeWidth={isCurrent ? 2.3 : 1.9} />
											<span class="flex-1 truncate">{navItem.label}</span>
											{#if navItem.alertCount}
												<span class="flex min-w-6 items-center justify-center rounded-full bg-red-500 px-1.5 text-[13px] font-semibold text-white"
													>{navItem.alertCount}</span
												>
											{:else if navItem.count}
												<span
													class="flex min-w-6 items-center justify-center rounded-full px-1.5 text-[13px] font-semibold {isCurrent
														? 'bg-ink/10 text-ink'
														: 'bg-white/10 text-rail-text'}">{navItem.count}</span
												>
											{/if}
										</a>
									</li>
								{/each}
							</ul>
						{/if}
					</div>
				{/each}
			</nav>
			<div class="border-t border-rail-line p-4">
				{#if app.user}
					<div class="flex items-center gap-3 rounded-lg px-2 py-1.5">
						<span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-500 font-display text-[17px] font-semibold text-white">
							{app.role === 'admin' ? 'A' : app.currentTeacher.name.slice(0, 1)}
						</span>
						<span class="min-w-0 flex-1 leading-tight">
							<span class="block truncate text-[16px] font-medium text-white"
								>{app.role === 'admin' ? 'ผู้ดูแลระบบ' : `ครู ${app.currentTeacher.name}`}</span
							>
							{#if app.role === 'teacher'}
								<button class="mt-0.5 block text-[14px] text-rail-muted hover:text-white hover:underline" onclick={() => (isChangePinOpen = true)}
									>เปลี่ยน PIN</button
								>
							{:else}
								<button
									class="mt-0.5 block max-w-full truncate text-left text-[14px] text-rail-muted hover:text-white hover:underline"
									onclick={() => (isChangePasswordOpen = true)}>เปลี่ยนรหัสผ่าน</button
								>
							{/if}
						</span>
						<button
							onclick={() => (isLogoutModalOpen = true)}
							class="flex size-10 items-center justify-center rounded-lg text-rail-muted hover:bg-rail-hover hover:text-white"
							aria-label="ออกจากระบบ"
							title="ออกจากระบบ"
						>
							<LogOut size={19} />
						</button>
					</div>
				{/if}
			</div>
		</aside>
		{#if app.role === 'teacher'}<ChangePinModal bind:open={isChangePinOpen} />{/if}
		{#if app.role === 'admin'}<ChangePasswordModal bind:open={isChangePasswordOpen} />{/if}
		<Modal bind:open={isLogoutModalOpen} title="ออกจากระบบ">
			<p class="text-[15px] text-ink-soft">
				{app.role === 'teacher'
					? 'ต้องการออกจากระบบใช่หรือไม่? ครั้งถัดไปจะต้องเลือกชื่อและใส่ PIN เพื่อเข้าสู่ระบบใหม่'
					: 'ต้องการออกจากระบบใช่หรือไม่? ครั้งถัดไปจะต้องเข้าสู่ระบบด้วยอีเมลและรหัสผ่านใหม่'}
			</p>
			{#snippet footer()}
				<button class="btn-ghost" onclick={() => (isLogoutModalOpen = false)} disabled={isLoggingOut}>ยกเลิก</button>
				<button class="btn-danger" onclick={confirmLogout} disabled={isLoggingOut}>ออกจากระบบ</button>
			{/snippet}
		</Modal>
		{#if isMobileNavOpen}
			<button class="fixed inset-0 z-20 bg-ink/40 lg:hidden" aria-label="ปิดเมนู" onclick={() => (isMobileNavOpen = false)}></button>
		{/if}

		<!-- Main -->
		<div class="flex min-w-0 flex-1 flex-col lg:pl-[272px]">
			<header class="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-line bg-white/95 px-4 backdrop-blur sm:px-8">
				<div class="flex items-center gap-3">
					<button
						class="flex size-11 items-center justify-center rounded-lg text-ink-soft hover:bg-page lg:hidden"
						onclick={() => (isMobileNavOpen = true)}
						aria-label="เมนู"
					>
						<Menu size={22} />
					</button>
					<p class="flex items-center gap-2 text-[16px] text-ink-soft">
						<span class="size-2 rounded-full bg-mark-400"></span>{formatThaiDate(TODAY)}
					</p>
				</div>
			</header>
			<main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-8">
				{#key page.url.pathname}<div class="reveal">{@render children()}</div>{/key}
			</main>
		</div>
	</div>
{/if}

<!-- Toasts -->
<div class="fixed right-4 bottom-4 z-50 space-y-2" aria-live="polite">
	{#each app.toasts as toast (toast.id)}
		<div class="flex items-center gap-2.5 rounded-lg bg-brand-900 px-4 py-3 text-[15px] text-white shadow-lg">
			{#if toast.kind === 'success'}<CircleCheck size={17} class="text-emerald-300" />{:else}<CircleAlert size={17} class="text-red-300" />{/if}
			{toast.message}
		</div>
	{/each}
</div>
