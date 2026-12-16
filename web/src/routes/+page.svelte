<script lang="ts">
	// Landing: two doors on a drawn school morning — attendance for teachers, search and reports for students and parents —
	// then step-by-step "how to start" for each kind of user below the fold (GettingStarted).
	import { Button } from '#lib/components/ui/button/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { schoolStore } from '#lib/stores/school.svelte.js';
	import SchoolBrand from '#lib/components/ui/SchoolBrand.svelte';
	import LandingScene from './LandingScene.svelte';
	import GettingStarted from './GettingStarted.svelte';
	import { ClipboardCheck, GraduationCap, Users, ArrowRight, ArrowDown, ChartPie, ShieldCheck } from '@lucide/svelte';

	/** Signed-in users go straight to their own area (students to their profile); everyone else signs in first. */
	const homeHrefByRole = { teacher: '/teacher', admin: '/admin', student: '/profile', guest: '/login' } as const;
	const teacherHref = $derived(homeHrefByRole[authStore.role]);
	const teacherAction = $derived(authStore.role === 'guest' ? 'เข้าสู่ระบบด้วย PIN' : 'ไปที่ระบบเช็คชื่อ');
</script>

<svelte:head><title>{schoolStore.info.name} · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<div class="frame">
	<div class="sheet flex flex-col">
		<!-- the first screen: the drawn morning (or the school's photo) behind the two doors -->
		<div class="relative flex min-h-dvh flex-col overflow-hidden {schoolStore.backgroundUrl ? '' : 'max-md:bg-brand-100'}">
			{#if schoolStore.backgroundUrl}
				<!-- the school's own photo (set in ข้อมูลโรงเรียน), washed light at the top so the title stays readable -->
				<img src={schoolStore.backgroundUrl} alt="" class="pointer-events-none absolute inset-0 size-full object-cover" fetchpriority="high" />
				<div class="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/80 via-white/25 to-ink/10"></div>
			{:else}
				<LandingScene />
			{/if}

			<header class="relative z-10 flex h-[72px] items-center justify-between gap-4 px-5 sm:px-8">
				<a href="/" class="flex min-w-0 items-center gap-3"><SchoolBrand variant="light" /></a>
				{#if authStore.role === 'guest'}
					<Button variant="outline" href="/admin" class="h-10 px-4 text-small"><ShieldCheck size={16} /><span class="hidden sm:inline">ผู้ดูแลระบบ</span></Button>
				{:else}
					<Button variant="outline" href={teacherHref} class="h-10 px-4 text-small">{authStore.user?.name}<ArrowRight size={16} /></Button>
				{/if}
			</header>

			<main class="relative z-10 mx-auto flex w-full max-w-[1100px] flex-1 flex-col px-5 pt-6 pb-[58vw] sm:px-8 sm:pt-10 md:pb-10 lg:pb-[22vh]">
				<div class="reveal mb-8 text-center sm:mb-10">
					<h1 class="text-[36px] leading-tight font-semibold sm:text-[48px]">ระบบ IT บริหารสถานศึกษา</h1>
					<p class="mt-2 text-lead text-ink-soft sm:text-[19px]">{schoolStore.info.name}</p>
					<a href="#start" class="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-body font-medium text-ink underline decoration-mark-400 decoration-2 underline-offset-4 hover:decoration-ink">
						ใช้งานครั้งแรก? ดูวิธีเริ่มต้นสำหรับแต่ละคน<ArrowDown size={16} />
					</a>
				</div>

				<div class="grid gap-5 md:grid-cols-2 md:gap-6">
					<!-- teachers -->
					<section class="card glass lift flex flex-col p-6 sm:p-7" aria-labelledby="teacher-door">
						<p class="flex items-center gap-2 text-body font-medium text-ink-soft">
							<span class="flex size-7 items-center justify-center rounded-full bg-mark-300 text-ink ring-1 ring-ink"><GraduationCap size={15} /></span>
							สำหรับคุณครู
						</p>
						<h2 id="teacher-door" class="mt-3 flex items-center gap-3 text-display leading-tight font-semibold">
							<ClipboardCheck size={30} strokeWidth={1.8} class="shrink-0" />ระบบเช็คชื่อ
						</h2>
						<p class="mt-3 text-lead text-ink-soft">เลือกห้อง คาบปัจจุบันเลือกไว้ให้แล้ว ใส่รหัสวิชา แล้วกดมา / สาย / ขาด / ลา ทีละคน — บันทึกแล้วผู้ปกครองเห็นทันที</p>
						<ul class="mt-4 space-y-1.5 text-body text-ink-soft">
							<li class="flex gap-2"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-ink"></span>เข้าสู่ระบบด้วยชื่อ + PIN 4 หลัก เครื่องนี้จำไว้ให้</li>
							<li class="flex gap-2"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-ink"></span>เช็คได้ทุกห้อง ทุกคาบ ไม่ต้องตั้งตารางสอน</li>
						</ul>
						<div class="mt-auto pt-6"><Button href={teacherHref}>{teacherAction}<ArrowRight size={17} /></Button></div>
					</section>

					<!-- students and parents -->
					<section class="card glass lift flex flex-col p-6 sm:p-7 [animation-delay:220ms]" aria-labelledby="family-door">
						<p class="flex items-center gap-2 text-body font-medium text-ink-soft">
							<span class="flex size-7 items-center justify-center rounded-full bg-mark-300 text-ink ring-1 ring-ink"><Users size={15} /></span>
							สำหรับนักเรียนและผู้ปกครอง
						</p>
						<h2 id="family-door" class="mt-3 flex items-center gap-3 text-display leading-tight font-semibold">
							<ChartPie size={30} strokeWidth={1.8} class="shrink-0" />ค้นหาและรายงาน
						</h2>
						<p class="mt-3 text-lead text-ink-soft">ดูการมาเรียนของนักเรียนรายคน รายห้อง หรือภาพรวมทั้งโรงเรียน — เปิดดูได้ทุกคน ไม่ต้องเข้าสู่ระบบ</p>
						<ul class="mt-4 space-y-1.5 text-body text-ink-soft">
							<li class="flex gap-2"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-ink"></span>ค้นด้วยชื่อ รหัสนักเรียน หรือห้อง เช่น ม.4/1</li>
							<li class="flex gap-2"><span class="mt-2 size-1.5 shrink-0 rounded-full bg-ink"></span>กราฟสรุปรายวัน รายห้อง และรายระดับชั้น</li>
						</ul>
						<div class="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-6">
							<Button href="/search">ค้นหาและดูรายงาน<ArrowRight size={17} /></Button>
							{#if authStore.role === 'guest'}
								<a href="/login?as=student" class="text-body font-medium text-ink-soft underline underline-offset-4 hover:text-ink">นักเรียนเข้าสู่ระบบ</a>
							{/if}
						</div>
					</section>
				</div>
			</main>
		</div>

		<GettingStarted />
	</div>
</div>
