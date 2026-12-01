<script lang="ts">
	// Public landing page: anyone can search students / rooms and open their attendance reports (no sign-in).
	import { replaceState } from '$app/navigation';
	import { app, type PublicSearchResult } from '#lib/store.svelte.js';
	import { Search, X, LoaderCircle, UserRound, DoorOpen, ChevronRight } from '@lucide/svelte';

	// Read ?q from the address bar: when coming back with the Back button, `page.url` can still be the previous page's URL.
	const initialSearch = typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('q') ?? '');
	let searchText = $state(initialSearch);
	let searchResult = $state<PublicSearchResult | null>(null);
	let isSearching = $state(false);
	let searchError = $state('');

	// Search as you type (debounced); the text is kept in the URL so "Back" from a report returns to the results.
	$effect(() => {
		const query = searchText.trim();
		const timer = setTimeout(async () => {
			replaceState(query ? `?q=${encodeURIComponent(query)}` : '/', {});
			if (!query) {
				searchResult = null;
				return;
			}
			isSearching = true;
			searchError = '';
			try {
				searchResult = await app.request<PublicSearchResult>(`/public/search?q=${encodeURIComponent(query)}`);
			} catch (error) {
				searchError = (error as Error).message;
			} finally {
				isSearching = false;
			}
		}, 250);
		return () => clearTimeout(timer);
	});

	const GRADES = [1, 2, 3, 4, 5, 6];
	const getClassroomsInGrade = (grade: number) =>
		app.classrooms.filter((classroom) => classroom.grade === grade).sort((first, second) => first.name.localeCompare(second.name, 'th'));
	const hasNoResults = $derived(!!searchResult && !searchResult.students.length && !searchResult.classrooms.length);
</script>

<svelte:head><title>รายงานการเช็คชื่อ · ระบบเช็คชื่อนักเรียน</title></svelte:head>

<section class="mx-auto max-w-2xl pt-6 pb-10 text-center sm:pt-12">
	<h1 class="text-[30px] leading-tight font-semibold sm:text-[36px]">ดูรายงานการเช็คชื่อ</h1>
	<p class="mt-3 text-[15px] text-slate-500">ค้นหานักเรียนด้วยชื่อหรือรหัสนักเรียน หรือเลือกห้องเรียนด้านล่าง — เปิดดูได้ทุกคน ไม่ต้องเข้าสู่ระบบ</p>

	<div class="relative mt-8">
		<Search size={20} class="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-400" />
		<!-- svelte-ignore a11y_autofocus -->
		<input
			class="input h-14 rounded-xl pr-12 pl-12 text-[16px] shadow-[0_2px_8px_rgba(20,38,64,0.06)]"
			placeholder="เช่น สมชาย, 66001, ม.4/1"
			aria-label="ค้นหานักเรียนหรือห้องเรียน"
			bind:value={searchText}
			autofocus
		/>
		{#if isSearching}
			<LoaderCircle size={18} class="absolute top-1/2 right-4 -translate-y-1/2 animate-spin text-slate-400" />
		{:else if searchText}
			<button class="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700" onclick={() => (searchText = '')} aria-label="ล้างคำค้นหา">
				<X size={18} />
			</button>
		{/if}
	</div>
</section>

{#if searchError}
	<p class="mx-auto mb-8 max-w-2xl rounded-lg bg-rose-50 px-4 py-3 text-[13px] text-rose-700" role="alert">{searchError}</p>
{:else if searchResult}
	<section class="mx-auto mb-12 max-w-2xl space-y-6" aria-live="polite">
		{#if hasNoResults}
			<p class="card px-5 py-10 text-center text-[14px] text-slate-500">ไม่พบนักเรียนหรือห้องที่ตรงกับ “{searchText.trim()}”</p>
		{/if}
		{#if searchResult.classrooms.length}
			<div>
				<h2 class="mb-2 px-1 text-[13px] font-medium text-slate-500">ห้องเรียน</h2>
				<ul class="card divide-y divide-line overflow-hidden">
					{#each searchResult.classrooms as classroom (classroom.id)}
						<li>
							<a href="/report/room/{classroom.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
								<span class="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><DoorOpen size={17} /></span>
								<span class="min-w-0 flex-1">
									<span class="block text-[15px] font-medium text-slate-900">ห้อง {classroom.name}</span>
									<span class="block text-[12px] text-slate-500">{classroom.room}</span>
								</span>
								<ChevronRight size={18} class="text-slate-300" />
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
		{#if searchResult.students.length}
			<div>
				<h2 class="mb-2 px-1 text-[13px] font-medium text-slate-500">
					นักเรียน{#if searchResult.students.length === 30}<span class="text-slate-400"> · แสดง 30 คนแรก พิมพ์ให้ละเอียดขึ้นเพื่อหาคนที่ต้องการ</span>{/if}
				</h2>
				<ul class="card divide-y divide-line overflow-hidden">
					{#each searchResult.students as student (student.id)}
						<li>
							<a href="/report/student/{student.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
								<span class="flex size-9 items-center justify-center rounded-full bg-slate-100 text-slate-500"><UserRound size={17} /></span>
								<span class="min-w-0 flex-1">
									<span class="block truncate text-[15px] font-medium text-slate-900">{student.prefix}{student.firstName} {student.lastName}</span>
									<span class="block text-[12px] text-slate-500"><span class="mono">{student.code}</span> · ห้อง {student.classroomName} · เลขที่ {student.number}</span>
								</span>
								<ChevronRight size={18} class="text-slate-300" />
							</a>
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	</section>
{/if}

{#if !searchResult}
	<section class="pb-8">
		<h2 class="mb-4 text-[17px] font-semibold">ห้องเรียนทั้งหมด</h2>
		<div class="space-y-5">
			{#if !app.classrooms.length}<p class="text-[13px] text-slate-500">ยังไม่มีห้องเรียนในระบบ</p>{/if}
			{#each GRADES as grade}
				{@const classrooms = getClassroomsInGrade(grade)}
				{#if classrooms.length}
					<div>
						<p class="mb-2 text-[13px] font-medium text-slate-500">มัธยมศึกษาปีที่ {grade}</p>
						<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
							{#each classrooms as classroom (classroom.id)}
								<a href="/report/room/{classroom.id}" class="card group px-4 py-3 transition-shadow hover:shadow-md">
									<span class="block font-display text-[17px] font-semibold text-slate-900 group-hover:text-brand-700">{classroom.name}</span>
									<span class="block truncate text-[12px] text-slate-500">{classroom.room}</span>
								</a>
							{/each}
						</div>
					</div>
				{/if}
			{/each}
		</div>
	</section>
{/if}
