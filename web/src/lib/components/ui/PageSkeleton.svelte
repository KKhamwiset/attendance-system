<script lang="ts" module>
	export type SkeletonVariant = 'home' | 'report' | 'table' | 'dashboard' | 'summary' | 'board' | 'teacher-login' | 'admin-login' | 'landing';

	/** Pick the skeleton that matches a route's real layout. */
	export function getSkeletonVariant(routeId: string | null): SkeletonVariant {
		if (routeId === '/') {
			return 'landing';
		}
		if (routeId === '/search') {
			return 'home';
		}
		if (routeId === '/login') {
			return 'teacher-login';
		}
		if (routeId?.startsWith('/report/')) {
			return 'report';
		}
		if (routeId === '/admin') {
			return 'dashboard';
		}
		return 'table';
	}
</script>

<script lang="ts">
	// Placeholder shapes shown while a page's data loads — same footprint as the real page so nothing jumps.
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	let { variant }: { variant: SkeletonVariant } = $props();
	const BAR_HEIGHTS = [72, 64, 78, 70, 58, 74, 30];
</script>

{#snippet header(hasActions = true)}
	<div class="mb-7 flex flex-wrap items-end justify-between gap-4">
		<div class="space-y-2.5">
			<Skeleton class="h-9 w-56" />
			<Skeleton class="h-4 w-80 max-w-[70vw]" />
		</div>
		{#if hasActions}<Skeleton class="h-11 w-32 rounded-lg" />{/if}
	</div>
{/snippet}

{#snippet tableRows(rowCount: number, columnCount = 4)}
	<div class="card overflow-hidden">
		<div class="flex gap-6 border-b border-line bg-page/70 px-4 py-3.5">
			{#each { length: columnCount } as _, index}<Skeleton class={`h-3.5 ${index === 0 ? 'w-24' : 'w-16'}`} />{/each}
		</div>
		{#each { length: rowCount } as _, rowIndex}
			<div class="flex items-center gap-6 border-t border-line px-4 py-4 first:border-t-0">
				<Skeleton class="size-9 shrink-0 rounded-lg" />
				<Skeleton class="h-4" style="width:{30 + ((rowIndex * 17) % 25)}%" />
				<Skeleton class="ml-auto h-6 w-20 rounded-full" />
			</div>
		{/each}
	</div>
{/snippet}

{#snippet summary(hasHeader = true)}
	<div class="space-y-5">
		{#if hasHeader}<div class="flex flex-wrap items-end justify-between gap-3">
			<div class="space-y-2.5">
				<Skeleton class="h-6 w-64" />
				<Skeleton class="h-4 w-72 max-w-[70vw]" />
			</div>
			<Skeleton class="h-11 w-64 rounded-xl" />
		</div>{/if}
		<div class="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<div class="card flex flex-wrap items-center justify-center gap-8 p-5">
				<Skeleton class="size-[200px] rounded-full" />
				<div class="w-48 space-y-4">
					{#each { length: 4 } as _}<Skeleton class="h-5" />{/each}
				</div>
			</div>
			<div class="card p-5">
				<Skeleton class="mb-6 h-5 w-40" />
				<div class="flex h-56 items-end gap-3 border-b border-line">
					{#each BAR_HEIGHTS as height}<Skeleton class="flex-1 rounded-b-none" style="height:{height}%" />{/each}
				</div>
			</div>
		</div>
	</div>
{/snippet}

{#snippet board()}
	<div class="card overflow-hidden">
		<div class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
			<div class="space-y-2.5">
				<Skeleton class="h-6 w-56" />
				<Skeleton class="h-4 w-80 max-w-[60vw]" />
			</div>
			<Skeleton class="h-11 w-52 rounded-lg" />
		</div>
		{#each { length: 5 } as _}
			<div class="flex items-center gap-2 border-t border-line px-4 py-2.5 first:border-t-0">
				<Skeleton class="mr-4 h-5 w-14" />
				{#each { length: 7 } as _}<Skeleton class="h-9 flex-1" />{/each}
			</div>
		{/each}
	</div>
{/snippet}

{#snippet signInCard(isTeacher: boolean)}
	<!-- same footprint as the sign-in pages: logo row, then the form card -->
	<div class="sheet-page">
		<div class="w-full max-w-sm">
			<div class="mb-8 flex items-center gap-3">
				<span class="flex size-10 items-center justify-center rounded-xl bg-mark-300"></span>
				<div class="space-y-1.5">
					<Skeleton class="h-5 w-20" />
					<Skeleton class="h-3.5 w-32" />
				</div>
			</div>
			<div class="card p-6">
				<Skeleton class="h-8 w-48" />
				<Skeleton class="mt-3 h-4 w-full" />
				<Skeleton class="mt-2 h-4 w-3/5" />
				<div class="mt-6 space-y-4">
					{#if isTeacher}
						<div>
							<Skeleton class="mb-2 h-4 w-16" />
							<Skeleton class="h-11 rounded-lg" />
							<div class="mt-2 divide-y divide-line border-y border-line">
								{#each [62, 48, 70, 55, 44] as width}
									<div class="flex h-12 items-center px-3.5"><Skeleton class="h-4" style="width:{width}%" /></div>
								{/each}
							</div>
						</div>
					{:else}
						{#each ['w-12', 'w-16'] as labelWidth}
							<div>
								<Skeleton class={`mb-2 h-4 ${labelWidth}`} />
								<Skeleton class="h-11 rounded-lg" />
							</div>
						{/each}
						<Skeleton class="h-11 rounded-lg bg-mark-300/50" />
					{/if}
				</div>
				{#if isTeacher}<Skeleton class="mx-auto mt-5 h-3.5 w-52" />{/if}
			</div>
			{#if isTeacher}
				<Skeleton class="mx-auto mt-5 h-3.5 w-28" />
			{:else}
				<div class="mt-5 flex justify-between"><Skeleton class="h-3.5 w-24" /><Skeleton class="h-3.5 w-24" /></div>
			{/if}
		</div>
	</div>
{/snippet}

<div aria-busy="true" aria-label="กำลังโหลด">
	<span class="sr-only">กำลังโหลดข้อมูล…</span>
	{#if variant === 'landing'}
		<!-- same footprint as the landing: brand row, title, two door cards -->
		<div class="frame">
			<div class="sheet flex flex-col">
				<div class="flex h-[72px] items-center justify-between px-5 sm:px-8">
					<div class="flex items-center gap-3"><span class="size-10 rounded-xl bg-mark-300"></span><Skeleton class="h-5 w-24" /></div>
					<Skeleton class="h-10 w-28 rounded-full" />
				</div>
				<div class="mx-auto w-full max-w-[1100px] px-5 pt-6 sm:px-8 sm:pt-10">
					<div class="mx-auto mb-10 flex flex-col items-center gap-3">
						<Skeleton class="h-12 w-80 max-w-full" />
						<Skeleton class="h-5 w-48" />
					</div>
					<div class="grid gap-6 md:grid-cols-2">
						{#each [0, 1] as _}
							<div class="card space-y-4 p-7">
								<Skeleton class="h-5 w-40" />
								<Skeleton class="h-9 w-56" />
								<Skeleton class="h-4 w-full" />
								<Skeleton class="h-4 w-4/5" />
								<Skeleton class="h-12 w-52 rounded-full" />
							</div>
						{/each}
					</div>
				</div>
			</div>
		</div>
	{:else if variant === 'teacher-login' || variant === 'admin-login'}
		{@render signInCard(variant === 'teacher-login')}
	{:else if variant === 'home'}
		<div class="mx-auto flex max-w-2xl flex-col items-center gap-3 pt-4 pb-8 sm:pt-8">
			<Skeleton class="h-11 w-80 max-w-full" />
			<Skeleton class="h-4 w-96 max-w-full" />
			<Skeleton class="mt-5 h-14 w-full rounded-xl" />
		</div>
		<div class="space-y-8">
			{@render summary()}
			{@render board()}
		</div>
	{:else if variant === 'summary'}
		{@render summary(false)}
	{:else if variant === 'board'}
		{@render board()}
	{:else if variant === 'report'}
		<Skeleton class="mb-5 h-5 w-14" />
		{@render header()}
		{@render tableRows(8, 5)}
	{:else if variant === 'dashboard'}
		{@render header()}
		<div class="card mb-6 space-y-4 p-5">
			<Skeleton class="h-6 w-44" />
			<div class="flex gap-6">{#each { length: 4 } as _}<Skeleton class="h-12 w-16" />{/each}</div>
			<Skeleton class="h-2.5 rounded-full" />
		</div>
		{@render board()}
	{:else}
		{@render header()}
		{@render tableRows(7)}
	{/if}
</div>
