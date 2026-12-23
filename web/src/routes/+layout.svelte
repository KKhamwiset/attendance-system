<script lang="ts">
	// Self-hosted fonts, only the weights the UI uses; each file covers Thai and Latin subsets, fetched by unicode-range on demand.
	import { Button } from '#lib/components/ui/button/index.js';
	import '@fontsource/sarabun/400.css';
	import '@fontsource/sarabun/500.css';
	import '@fontsource/sarabun/600.css';
	import '@fontsource/pridi/600.css';
	import '@fontsource/jetbrains-mono/400.css';
	import '@fontsource/jetbrains-mono/500.css';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';
	import type { Component } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import type { Department } from '#lib/types.js';
	import { DEPARTMENTS, DEPARTMENT_ACCESS, DEPARTMENT_NAV_LABELS, formatUserDepartments } from '#lib/utils/departments.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { leaveStore } from '#lib/stores/leaves.svelte.js';
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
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
		Menu,
		ChevronDown,
		LogOut,
		Clock,
		CalendarDays,
		CalendarRange,
		History,
		LoaderCircle,
		AlertTriangle,
		CalendarCheck2,
		Award,
		ScanFace,
		Camera,
		Gauge,
		UserMinus,
		Repeat,
		Wallet,
		Sparkles
	} from '@lucide/svelte';
	import { onMount } from 'svelte';
	import TodayHeader from './TodayHeader.svelte';
	import PageSkeleton, { getSkeletonVariant } from '#lib/components/ui/PageSkeleton.svelte';
	import ChangePinModal from '#lib/components/auth/ChangePinModal.svelte';
	import ChangePasswordModal from '#lib/components/auth/ChangePasswordModal.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import * as Collapsible from '#lib/components/ui/collapsible/index.js';
	import SchoolBrand from '#lib/components/ui/SchoolBrand.svelte';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';

	let { children }: LayoutProps = $props();
	let isMobileNavOpen = $state(false);
	let isChangePinOpen = $state(false);
	let isChangePasswordOpen = $state(false);
	let isLogoutModalOpen = $state(false);
	let isLoggingOut = $state(false);

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	/** `alertCount` shows a red badge (needs attention); `count` a quiet one. */
	type NavItem = { href: string; label: string; icon: Component<any>; count?: number; alertCount?: number };
	// Grouped by ฝ่าย (the admin sees every ฝ่าย; a teacher sees 'งานของฉัน' plus their own ฝ่าย). The profile lives in the user block at the bottom of the rail, not here.
	const reportItem: NavItem = { href: '/search', label: 'รายงานการเช็คชื่อ', icon: FileSearch };
	const atRiskItem: NavItem = { href: '/at-risk', label: 'นักเรียนเสี่ยง มส.', icon: AlertTriangle };
	const behaviorItem: NavItem = { href: '/behavior', label: 'คะแนนความประพฤติ', icon: Award };
	const faceScanItem: NavItem = { href: '/face/scan', label: 'สแกนหน้าเข้าโรงเรียน', icon: ScanFace };
	const faceEnrollItem: NavItem = { href: '/face/enroll', label: 'ลงทะเบียนใบหน้า', icon: Camera };
	const staffLeaveItem: NavItem = { href: '/staff-leaves', label: 'การลาของครู', icon: UserMinus };
	const aiToolsItem: NavItem = { href: '/ai-tools', label: 'ผู้ช่วย AI', icon: Sparkles };
	type NavGroup = { title: string; items: NavItem[] };
	const departmentTitle = (department: Department) => `ฝ่าย${DEPARTMENT_NAV_LABELS[department]}`;
	const navGroups = $derived.by((): NavGroup[] => {
		if (authStore.role === 'teacher') {
			const myRoomIds = classroomStore.classrooms
				.filter((classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId))
				.map((classroom) => classroom.id);
			const pendingLeaves = leaveStore.countPendingFor(myRoomIds);
			const myDepartments = DEPARTMENTS.filter((department) => authStore.user?.departments?.includes(department));
			const isAtRiskSchoolWide = authStore.canUse('atRiskSchoolWide');
			// school-wide pages sit under the ฝ่าย that grants them (see DEPARTMENT_ACCESS); at-risk once, under the first such ฝ่าย
			const atRiskDepartment = myDepartments.find((department) => (DEPARTMENT_ACCESS.atRiskSchoolWide as readonly Department[]).includes(department));
			const departmentItems = (department: Department): NavItem[] => [
				...(department === 'GENERAL' ? [faceScanItem] : []),
				...(department === atRiskDepartment ? [atRiskItem] : [])
			];
			return [
				{
					title: 'งานของฉัน',
					items: [
						{ href: '/teacher', label: 'เช็คชื่อ', icon: ClipboardCheck },
						{
							href: '/teacher/classes',
							label: 'ห้องที่รับผิดชอบ',
							icon: Users,
							count: myRoomIds.length
						},
						{ href: '/leaves', label: 'ใบลาออนไลน์', icon: CalendarCheck2, alertCount: pendingLeaves || undefined },
						behaviorItem,
						faceEnrollItem,
						// a homeroom teacher outside วิชาการ / ทั่วไป sees at-risk for their own rooms
						...(!isAtRiskSchoolWide && myRoomIds.length ? [atRiskItem] : []),
						reportItem,
						staffLeaveItem,
						aiToolsItem
					]
				},
				// a ฝ่าย with no pages of its own yet (บุคคล, แผนและงบประมาณ) gets no group until it has some
				...myDepartments
					.map((department) => ({ title: departmentTitle(department), items: departmentItems(department) }))
					.filter((navGroup) => navGroup.items.length > 0)
			];
		}
		if (authStore.role === 'admin') {
			// The admin has every ฝ่าย, each in its own group, with full access.
			const pendingLeaves = leaveStore.countPendingFor();
			return [
				{
					title: 'ภาพรวม',
					items: [
						{ href: '/admin', label: 'ภาพรวม', icon: LayoutDashboard },
						{ href: '/admin/executive', label: 'ภาพรวมผู้บริหาร', icon: Gauge },
						reportItem,
						aiToolsItem
					]
				},
				{
					title: departmentTitle('ACADEMIC'),
					items: [
						atRiskItem,
						{ href: '/admin/rooms', label: 'ห้องเรียน', icon: Building2, count: classroomStore.classrooms.length },
						{ href: '/admin/subjects', label: 'รายวิชา', icon: BookOpen, count: academicStore.subjects.length },
						{ href: '/admin/periods', label: 'คาบเรียน', icon: Clock, count: academicStore.periods.length },
						{
							href: '/admin/timetable',
							label: 'ตารางเรียน',
							icon: CalendarDays,
							count: classroomStore.classrooms.filter((classroom) => classroom.timetableUpdatedAt).length
						},
						{ href: '/admin/calendar', label: 'ภาคเรียนและวันหยุด', icon: CalendarRange, count: academicStore.holidays.length || undefined }
					]
				},
				{
					title: departmentTitle('PERSONNEL'),
					items: [
						{
							href: '/admin/teachers',
							label: 'ครู',
							icon: GraduationCap,
							alertCount: teacherStore.teachers.filter((teacher) => !teacher.hasPin || teacher.locked).length
						},
						staffLeaveItem,
						{ href: '/admin/substitutions', label: 'จัดครูสอนแทน', icon: Repeat }
					]
				},
				{
					title: departmentTitle('BUDGET'),
					items: [{ href: '/admin/budget', label: 'งบประมาณโครงการ', icon: Wallet }]
				},
				{
					title: departmentTitle('GENERAL'),
					items: [
						faceScanItem,
						faceEnrollItem,
						{ href: '/leaves', label: 'ใบลาออนไลน์', icon: CalendarCheck2, alertCount: pendingLeaves || undefined },
						behaviorItem
					]
				},
				{
					title: 'ตั้งค่าระบบ',
					items: [
						{ href: '/admin/school', label: 'ข้อมูลโรงเรียน', icon: School },
						{ href: '/admin/import', label: 'นำเข้าจาก Excel', icon: FileSpreadsheet },
						{ href: '/admin/logs', label: 'ประวัติการแก้ไข', icon: History }
					]
				}
			];
		}
		if (authStore.role === 'student' && authStore.user) {
			return [
				{
					title: 'นักเรียน',
					items: [
						{ href: `/report/student/${authStore.user.id}`, label: 'การมาเรียนของฉัน', icon: ClipboardCheck },
						{ href: '/leaves', label: 'ใบลาออนไลน์', icon: CalendarCheck2 },
						behaviorItem,
						reportItem
					]
				}
			];
		}
		return [{ title: 'รายงาน', items: [reportItem] }];
	});
	const isProfilePage = $derived(page.route.id === '/profile');
	/** Groups the user opened or closed by hand; the rest follow `isGroupOpenByDefault`. */
	let groupOpenOverrides = $state<Record<string, boolean>>({});
	/** The admin's rail is long, so only ภาพรวม and the group of the current page start open; other roles see every group open. */
	const isGroupOpenByDefault = (navGroup: NavGroup) =>
		authStore.role !== 'admin' || navGroup.title === 'ภาพรวม' || navGroup.items.some((navItem) => isActive(navItem.href));
	const isGroupOpen = (navGroup: NavGroup) => groupOpenOverrides[navGroup.title] ?? isGroupOpenByDefault(navGroup);
	const toggleGroup = (navGroup: NavGroup) => (groupOpenOverrides = { ...groupOpenOverrides, [navGroup.title]: !isGroupOpen(navGroup) });

	const isActive = (href: string) => {
		const routeId = page.route.id ?? '';
		// a student's own report has its own item; every other report belongs to รายงานการเช็คชื่อ
		const isOwnReport = authStore.role === 'student' && page.url.pathname === `/report/student/${authStore.user?.id}`;
		if (href.startsWith('/report/student/')) {
			return isOwnReport;
		}
		if (href === '/search') {
			return routeId === '/search' || (routeId.startsWith('/report') && !isOwnReport);
		}
		if (href === '/teacher') {
			return routeId === '/teacher' || routeId === '/teacher/attendance';
		}
		if (href === '/admin') {
			return routeId === '/admin';
		}
		return routeId.startsWith(href);
	};

	onMount(() => authStore.initialize());

	async function confirmLogout() {
		if (isLoggingOut) {
			return;
		}
		isLoggingOut = true;
		try {
			isLogoutModalOpen = false;
			isMobileNavOpen = false;
			// Leave protected routes (/admin, /teacher, /profile) before clearing the user so no Forbidden/login gate flashes.
			if (page.url.pathname !== '/') {
				await goto('/');
			}
			await authStore.logout();
			toastStore.show('ออกจากระบบแล้ว');
		} finally {
			isLoggingOut = false;
		}
	}

	const isLoginPage = $derived(page.route.id === '/login');
	/** The landing page draws its own full-screen scene, like the sign-in pages. */
	const isLanding = $derived(page.route.id === '/');
	const isAdminLoginGate = $derived((page.route.id ?? '').startsWith('/admin') && authStore.role !== 'admin');
</script>

<svelte:head>
	<link rel="icon" href={schoolStore.logoUrl ?? favicon} />
</svelte:head>

{#if !authStore.isReady}
	<!-- First load: the shell's own shape (sidebar when a sign-in is saved, top bar for visitors) with the page's skeleton -->
	{#if isLanding}
		<PageSkeleton variant="landing" />
	{:else if isLoginPage}
		<PageSkeleton variant="teacher-login" />
	{:else if (page.route.id ?? '').startsWith('/admin') && !authStore.token}
		<PageSkeleton variant="admin-login" />
	{:else if authStore.token}
		<div class="frame"><div class="sheet flex overflow-clip">
			<aside class="hidden w-[272px] shrink-0 flex-col gap-3 border-r border-ink bg-rail px-4 pt-4 lg:flex" aria-hidden="true">
				<div class="mb-4 flex h-14 items-center gap-3 px-2">
					<span class="size-10 rounded-xl bg-mark-300"></span><span class="h-5 w-28 rounded bg-page"></span>
				</div>
				{#each { length: 6 } as _}<div class="h-12 rounded-full bg-page"></div>{/each}
			</aside>
			<div class="flex min-w-0 flex-1 flex-col">
				<div class="h-16 border-b border-ink"></div>
				<main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-8"><PageSkeleton variant={getSkeletonVariant(page.route.id)} /></main>
			</div>
		</div></div>
	{:else}
		<div class="frame"><div class="sheet flex flex-col overflow-clip">
			<div class="h-[72px] border-b border-ink"></div>
			<main class="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-8"><PageSkeleton variant={getSkeletonVariant(page.route.id)} /></main>
		</div></div>
	{/if}
{:else if isLoginPage || isAdminLoginGate || isLanding}
	{@render children()}
{:else if authStore.role === 'guest'}
	<!-- Visitors: public reports only, so a simple top bar instead of the sidebar -->
	<div class="frame"><div class="sheet flex flex-col overflow-clip">
		<header class="sticky top-0 z-10 border-b border-ink bg-white/95 backdrop-blur">
			<div class="mx-auto flex h-[72px] w-full max-w-[1100px] items-center justify-between gap-4 px-4 sm:px-8">
				<a href="/" class="flex min-w-0 items-center gap-3">
					<SchoolBrand variant="light" />
				</a>
				<Button variant="outline" href="/login"><LogIn size={15} />เข้าสู่ระบบ</Button>
			</div>
		</header>
		<main class="mx-auto w-full max-w-[1100px] flex-1 px-4 py-8 sm:px-8">
			{#key page.url.pathname}<div class="reveal">{@render children()}</div>{/key}
		</main>
	</div></div>
{:else}
	<div class="frame"><div class="sheet flex overflow-clip">
		<!-- Rail: part of the white sheet, black rule on its edge, pink pill for the current place.
		     The same contents sit in the sticky column on a desktop and in a sheet from the left on a phone. -->
		{#snippet rail()}
			<a href="/" class="flex h-[72px] min-w-0 items-center gap-3 px-6">
				<SchoolBrand variant="dark" />
			</a>
			<nav class="flex-1 space-y-2.5 overflow-y-auto px-4 pt-1 pb-1" aria-label="เมนูหลัก">
				{#each navGroups as navGroup}
					{@const isCollapsed = !isGroupOpen(navGroup)}
					<Collapsible.Root open={!isCollapsed} onOpenChange={() => toggleGroup(navGroup)}>
						<Collapsible.Trigger
							class="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-small font-medium tracking-wide text-rail-muted hover:text-rail-text"
						>
							<ChevronDown size={16} class="shrink-0 transition-transform {isCollapsed ? '-rotate-90' : ''}" /><span class="flex-1 text-left leading-tight">{navGroup.title}</span>
						</Collapsible.Trigger>
						<Collapsible.Content>
							<ul class="space-y-1">
								{#each navGroup.items as navItem}
									{@const isCurrent = isActive(navItem.href)}
									<li>
										<a
											href={navItem.href}
											onclick={() => (isMobileNavOpen = false)}
											aria-current={isCurrent ? 'page' : undefined}
											class="flex h-11 items-center gap-3 rounded-full px-4 text-lead transition-colors {isCurrent
												? 'bg-mark-400 font-semibold text-ink'
												: 'text-rail-text hover:bg-rail-hover'}"
										>
											<navItem.icon size={20} strokeWidth={isCurrent ? 2.3 : 1.9} />
											<span class="flex-1 truncate">{navItem.label}</span>
											{#if navItem.alertCount}
												<span class="flex min-w-6 items-center justify-center rounded-full bg-absent-ink px-1.5 text-caption font-semibold text-white"
													>{navItem.alertCount}</span
												>
											{:else if navItem.count}
												<span
													class="flex min-w-6 items-center justify-center rounded-full px-1.5 text-caption font-semibold {isCurrent
														? 'bg-brand-600 text-white'
														: 'bg-page text-rail-text ring-1 ring-ink/15'}">{navItem.count}</span
												>
											{/if}
										</a>
									</li>
								{/each}
							</ul>
						</Collapsible.Content>
					</Collapsible.Root>
				{/each}
			</nav>
			<div class="border-t border-rail-line px-4 py-3">
				{#if authStore.user}
					<!-- The profile's place in the rail: tinted while /profile is open -->
					<div class="flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors {isProfilePage ? 'bg-mark-50' : ''}">
						<a
							href="/profile"
							aria-current={isProfilePage ? 'page' : undefined}
							onclick={() => (isMobileNavOpen = false)}
							class="flex min-w-0 flex-1 items-center gap-3 rounded-lg transition-opacity hover:opacity-90"
							title="แก้ไขโปรไฟล์"
						>
							<UserAvatar
								src={authStore.currentAvatarUrl}
								name={authStore.role === 'teacher' ? authStore.currentTeacher.name : authStore.user.name}
								size="md"
								tone="rail"
							/>
							<span class="min-w-0 flex-1 leading-tight">
								{#if formatUserDepartments(authStore.user)}
									<!-- the teacher's ฝ่าย above their name, in the rail's pink; up to two lines when they belong to several -->
									<span class="mb-0.5 line-clamp-2 text-caption leading-snug font-semibold text-mark-700" title={formatUserDepartments(authStore.user)}
										>{formatUserDepartments(authStore.user, { short: true })}</span
									>
								{/if}
								<span class="block truncate text-lead font-semibold text-rail-text"
									>{authStore.role === 'teacher' ? `ครู ${authStore.currentTeacher.name}` : authStore.user.name}</span
								>
								<span class="mt-0.5 block text-caption text-rail-muted">แก้ไขโปรไฟล์</span>
							</span>
						</a>
						<button
							onclick={() => (isLogoutModalOpen = true)}
							class="flex size-11 shrink-0 items-center justify-center rounded-lg text-rail-muted hover:bg-rail-hover hover:text-rail-text"
							aria-label="ออกจากระบบ"
							title="ออกจากระบบ"
						>
							<LogOut size={19} />
						</button>
					</div>
				{/if}
			</div>
		{/snippet}
		<aside class="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col border-r border-ink bg-rail text-rail-text lg:flex">
			{@render rail()}
		</aside>
		<Sheet.Root bind:open={isMobileNavOpen}>
			<Sheet.Content
				side="left"
				showCloseButton={false}
				class="gap-0 border-ink bg-rail p-0 text-body text-rail-text shadow-2xl data-[side=left]:w-[272px] lg:hidden"
			>
				<Sheet.Title class="sr-only">เมนู</Sheet.Title>
				{@render rail()}
			</Sheet.Content>
		</Sheet.Root>
		{#if authStore.role === 'teacher'}<ChangePinModal bind:open={isChangePinOpen} />{/if}
		{#if authStore.role === 'admin'}<ChangePasswordModal bind:open={isChangePasswordOpen} />{/if}
		<Modal bind:open={isLogoutModalOpen} title="ออกจากระบบ">
			<p class="text-body text-ink-soft">
				{authStore.role === 'teacher'
					? 'ต้องการออกจากระบบใช่หรือไม่? ครั้งถัดไปจะต้องเลือกชื่อและใส่ PIN เพื่อเข้าสู่ระบบใหม่'
					: authStore.role === 'student'
						? 'ต้องการออกจากระบบใช่หรือไม่? ครั้งถัดไปจะต้องใส่รหัสนักเรียนและรหัสผ่านเพื่อเข้าสู่ระบบใหม่'
						: 'ต้องการออกจากระบบใช่หรือไม่? ครั้งถัดไปจะต้องเข้าสู่ระบบด้วยอีเมลและรหัสผ่านใหม่'}
			</p>
			{#snippet footer()}
				<Button variant="outline" onclick={() => (isLogoutModalOpen = false)} disabled={isLoggingOut}>ยกเลิก</Button>
				<Button variant="destructive" onclick={confirmLogout} disabled={isLoggingOut}>ออกจากระบบ</Button>
			{/snippet}
		</Modal>

		<!-- Main -->
		<div class="flex min-w-0 flex-1 flex-col">
			<header class="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b border-ink bg-white/95 px-4 backdrop-blur sm:px-8">
				<div class="flex items-center gap-3">
					<button
						class="flex size-11 items-center justify-center rounded-lg text-ink-soft hover:bg-page lg:hidden"
						onclick={() => (isMobileNavOpen = true)}
						aria-label="เมนู"
					>
						<Menu size={22} />
					</button>
					<TodayHeader />
				</div>
			</header>
			<main class="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-8">
				{#key page.url.pathname}<div class="reveal">{@render children()}</div>{/key}
			</main>
		</div>
	</div></div>
{/if}

<!-- Transaction busy overlay: blocks clicks while saves/deletes/imports are in flight -->
{#if toastStore.isBusy}
	<div
		class="fixed inset-0 z-[60] flex cursor-wait items-center justify-center bg-ink/25 p-4 backdrop-blur-[1.5px]"
		role="status"
		aria-live="assertive"
		aria-busy="true"
	>
		<div class="flex items-center gap-3 rounded-xl border border-ink bg-white px-5 py-3.5 shadow-xl shadow-ink/15">
			<LoaderCircle size={19} class="shrink-0 animate-spin text-mark-700" />
			<span class="text-body font-medium text-ink">{toastStore.busyLabel}</span>
		</div>
	</div>
{/if}

<!-- Toasts -->
<Toaster />
