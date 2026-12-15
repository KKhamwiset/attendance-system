<script lang="ts">
	// Shown inside the app shell for a URL with no page (404) or an error thrown while a page loads.
	import { Button } from '#lib/components/ui/button/index.js';
	import { page } from '$app/state';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { ArrowLeft, House, RotateCw, SearchX, TriangleAlert } from '@lucide/svelte';

	const isNotFound = $derived(page.status === 404);
	/** Each role's own start page, so "home" never lands a signed-in user on the public landing page. */
	const homeHref = $derived(authStore.role === 'admin' ? '/admin' : authStore.role === 'teacher' ? '/teacher' : authStore.role === 'student' ? '/profile' : '/');
	const missingPath = $derived.by(() => {
		try {
			return decodeURIComponent(page.url.pathname);
		} catch {
			return page.url.pathname;
		}
	});
</script>

<svelte:head><title>{isNotFound ? 'ไม่พบหน้านี้' : 'เกิดข้อผิดพลาด'} · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<div class="card mx-auto mt-16 max-w-md p-8 text-center" role="alert">
	<div
		class="mx-auto mb-4 flex size-12 items-center justify-center rounded-full {isNotFound ? 'bg-brand-50 text-brand-700' : 'bg-absent-50 text-absent-ink'}"
	>
		{#if isNotFound}<SearchX size={24} />{:else}<TriangleAlert size={24} />{/if}
	</div>
	<p class="figure text-caption text-ink-faint">{page.status}</p>
	{#if isNotFound}
		<h1 class="mt-1 text-title font-semibold">ไม่พบหน้านี้</h1>
		<p class="mt-1.5 text-body text-ink-faint">ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว</p>
		<p class="mono mt-3 truncate rounded-lg bg-page px-3 py-2 text-caption text-ink-soft" title={missingPath}>{missingPath}</p>
	{:else}
		<h1 class="mt-1 text-title font-semibold">เกิดข้อผิดพลาด</h1>
		<p class="mt-1.5 text-body text-ink-faint">ระบบขัดข้องชั่วคราว ลองโหลดหน้านี้ใหม่อีกครั้ง ถ้ายังไม่หายให้แจ้งผู้ดูแลระบบ</p>
	{/if}

	<div class="mt-6 flex flex-wrap justify-center gap-2">
		{#if isNotFound}
			<Button href={homeHref}><House size={16} />กลับหน้าหลัก</Button>
		{:else}
			<Button onclick={() => location.reload()}><RotateCw size={16} />โหลดใหม่</Button>
			<Button variant="outline" href={homeHref}><House size={16} />กลับหน้าหลัก</Button>
		{/if}
		<Button variant="outline" onclick={() => history.back()}><ArrowLeft size={16} />ย้อนกลับ</Button>
	</div>
</div>
