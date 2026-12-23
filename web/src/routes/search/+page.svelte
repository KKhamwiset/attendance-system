<script lang="ts">
	import { getRoomLocation } from '#lib/utils/attendance.js';
	// Public landing page: anyone can search students / rooms and open their attendance reports (no sign-in).
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import type { PublicSearchResult } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import AttendanceSummary from './AttendanceSummary.svelte';
	import CheckStatusBoard from '#lib/components/report/CheckStatusBoard.svelte';
	import { Search, X, LoaderCircle, UserRound, DoorOpen, ChevronRight } from '@lucide/svelte';

	// Read ?q from the address bar: when coming back with the Back button, `page.url` can still be the previous page's URL.
	const initialSearch = typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('q') ?? '');
	let searchText = $state(initialSearch);
	let searchResult = $state<PublicSearchResult | null>(null);
	let isSearching = $state(false);
	let searchError = $state('');
	let scope = $state('all');

	// Search as you type (debounced); the text is kept in the URL so "Back" from a report returns to the results.
	$effect(() => {
		const query = searchText.trim();
		const timer = setTimeout(async () => {
			void goto(query ? `?q=${encodeURIComponent(query)}` : '/search', { replace: true, shallow: true });
			if (!query) {
				searchResult = null;
				return;
			}
			isSearching = true;
			searchError = '';
			try {
				searchResult = await apiClient.request<PublicSearchResult>(`/public/search?q=${encodeURIComponent(query)}`);
			} catch (error) {
				searchError = (error as Error).message;
			} finally {
				isSearching = false;
			}
		}, 250);
		return () => clearTimeout(timer);
	});

	// Ready to type on a desk machine; on a phone the keyboard would cover the overview, so wait for a tap there.
	let searchInput = $state<HTMLInputElement | null>(null);
	onMount(() => {
		if (window.matchMedia('(pointer: fine)').matches) {
			searchInput?.focus();
		}
	});

	const hasNoResults = $derived(!!searchResult && !searchResult.students.length && !searchResult.classrooms.length);
</script>

<svelte:head><title>รายงานการเช็คชื่อ · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<section class="mx-auto max-w-2xl pt-4 pb-8 text-center sm:pt-8">
	<h1 class="text-[34px] leading-tight font-semibold sm:text-[40px]">ดูรายงานการเช็คชื่อ</h1>
	<p class="mt-3 text-lead text-balance text-ink-faint">ค้นหานักเรียนด้วยชื่อหรือรหัสนักเรียน หรือดูภาพรวมทั้งโรงเรียนด้านล่าง — เปิดดูได้ทุกคน ไม่ต้องเข้าสู่ระบบ</p>

	<div class="relative mt-8">
		<Search size={20} class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-ink-faint" />
		<Input
			bind:ref={searchInput}
			enterkeyhint="search"
			class="h-14 rounded-xl pr-12 pl-12 text-title shadow-field"
			placeholder="เช่น สมชาย, 66001, ม.4/1"
			aria-label="ค้นหานักเรียนหรือห้องเรียน"
			bind:value={searchText}
		/>
		{#if isSearching}
			<LoaderCircle size={18} class="absolute top-1/2 right-4 -translate-y-1/2 animate-spin text-ink-faint" />
		{:else if searchText}
			<button class="absolute top-1/2 right-1 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-ink-faint hover:text-ink-soft" onclick={() => (searchText = '')} aria-label="ล้างคำค้นหา">
				<X size={18} />
			</button>
		{/if}
	</div>
</section>

{#if searchError}
	<Alert class="mx-auto mb-8 max-w-2xl px-4 py-3">{searchError}</Alert>
{:else if searchResult}
	<section class="mx-auto mb-12 max-w-2xl space-y-6" aria-live="polite">
		{#if hasNoResults}
			<p class="card px-5 py-10 text-center text-lead text-ink-faint">ไม่พบนักเรียนหรือห้องที่ตรงกับ “{searchText.trim()}”</p>
		{/if}
		{#if searchResult.classrooms.length}
			<div>
				<h2 class="mb-2 px-1 text-body font-medium text-ink-faint">ห้องเรียน</h2>
				<ul class="card divide-y divide-line overflow-hidden">
					{#each searchResult.classrooms as classroom (classroom.id)}
						<li>
							<a href="/report/room/{classroom.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-page">
								<span class="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><DoorOpen size={17} /></span>
								<span class="min-w-0 flex-1">
									<span class="block text-lead font-medium text-ink">ห้อง {classroom.name}</span>
									{#if getRoomLocation(classroom.room)}<span class="block text-small text-ink-faint">{getRoomLocation(classroom.room)}</span>{/if}
								</span>
								<ChevronRight size={18} class="text-ink-faint/50" />
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if searchResult.students.length}
			<div>
				<h2 class="mb-2 px-1 text-body font-medium text-ink-faint">
					นักเรียน{#if searchResult.students.length === 30}<span class="text-ink-faint"> · แสดง 30 คนแรก พิมพ์ให้ละเอียดขึ้นเพื่อหาคนที่ต้องการ</span>{/if}
				</h2>
				<ul class="card divide-y divide-line overflow-hidden">
					{#each searchResult.students as student (student.id)}
						<li>
							<a href="/report/student/{student.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-page">
								<span class="flex size-9 items-center justify-center rounded-full bg-page text-ink-faint"><UserRound size={17} /></span>
								<span class="min-w-0 flex-1">
									<span class="block truncate text-lead font-medium text-ink">{student.prefix}{student.firstName} {student.lastName}</span>
									<span class="block text-small text-ink-faint"><span class="mono">{student.code}</span> · ห้อง {student.classroomName} · เลขที่ {student.number}</span>
								</span>
								<ChevronRight size={18} class="text-ink-faint/50" />
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>
{/if}

{#if !searchResult}
	<div class="space-y-8 pb-10">
		<AttendanceSummary bind:scope />
		<CheckStatusBoard bind:scope />
	</div>
{/if}
