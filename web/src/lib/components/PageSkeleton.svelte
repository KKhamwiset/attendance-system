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
	let { variant }: { variant: SkeletonVariant } = $props();
	const BAR_HEIGHTS = [72, 64, 78, 70, 58, 74, 30];
</script>

{#snippet header(hasActions = true)}
	<div class="mb-7 flex flex-wrap items-end justify-between gap-4">
		<div class="space-y-2.5">
			<div class="skeleton h-9 w-56"></div>
			<div class="skeleton h-4 w-80 max-w-[70vw]"></div>
		</div>
		{#if hasActions}<div class="skeleton h-11 w-32 rounded-lg"></div>{/if}
	</div>
{/snippet}

{#snippet tableRows(rowCount: number, columnCount = 4)}
	<div class="card overflow-hidden">
		<div class="flex gap-6 border-b border-line bg-page/70 px-4 py-3.5">
			{#each { length: columnCount } as _, index}<div class="skeleton h-3.5 {index === 0 ? 'w-24' : 'w-16'}"></div>{/each}
		</div>
		{#each { length: rowCount } as _, rowIndex}
			<div class="flex items-center gap-6 border-t border-line px-4 py-4 first:border-t-0">
				<div class="skeleton size-9 shrink-0 rounded-lg"></div>
				<div class="skeleton h-4" style="width:{30 + ((rowIndex * 17) % 25)}%"></div>
				<div class="skeleton ml-auto h-6 w-20 rounded-full"></div>
			</div>
		{/each}
	</div>
{/snippet}

{#snippet summary(hasHeader = true)}
	<div class="space-y-5">
		{#if hasHeader}<div class="flex flex-wrap items-end justify-between gap-3">
			<div class="space-y-2.5">
				<div class="skeleton h-6 w-64"></div>
				<div class="skeleton h-4 w-72 max-w-[70vw]"></div>
			</div>
			<div class="skeleton h-11 w-64 rounded-xl"></div>
		</div>{/if}
		<div class="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
			<div class="card flex flex-wrap items-center justify-center gap-8 p-5">
				<div class="skeleton size-[200px] rounded-full"></div>
				<div class="w-48 space-y-4">
					{#each { length: 4 } as _}<div class="skeleton h-5"></div>{/each}
				</div>
			</div>
			<div class="card p-5">
				<div class="skeleton mb-6 h-5 w-40"></div>
				<div class="flex h-56 items-end gap-3 border-b border-line">
					{#each BAR_HEIGHTS as height}<div class="skeleton flex-1 rounded-b-none" style="height:{height}%"></div>{/each}
				</div>
			</div>
		</div>
	</div>
{/snippet}

{#snippet board()}
	<div class="card overflow-hidden">
		<div class="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
			<div class="space-y-2.5">
				<div class="skeleton h-6 w-56"></div>
				<div class="skeleton h-4 w-80 max-w-[60vw]"></div>
			</div>
			<div class="skeleton h-11 w-52 rounded-lg"></div>
		</div>
		{#each { length: 5 } as _}
			<div class="flex items-center gap-2 border-t border-line px-4 py-2.5 first:border-t-0">
				<div class="skeleton mr-4 h-5 w-14"></div>
				{#each { length: 7 } as _}<div class="skeleton h-9 flex-1"></div>{/each}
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
				<span class="space-y-1.5">
					<span class="skeleton block h-5 w-20"></span>
					<span class="skeleton block h-3.5 w-32"></span>
				</span>
			</div>
			<div class="card p-6">
				<div class="skeleton h-8 w-48"></div>
				<div class="skeleton mt-3 h-4 w-full"></div>
				<div class="skeleton mt-2 h-4 w-3/5"></div>
				<div class="mt-6 space-y-4">
					{#if isTeacher}
						<div>
							<div class="skeleton mb-2 h-4 w-16"></div>
							<div class="skeleton h-11 rounded-lg"></div>
							<div class="mt-2 divide-y divide-line border-y border-line">
								{#each [62, 48, 70, 55, 44] as width}
									<div class="flex h-12 items-center px-3.5"><div class="skeleton h-4" style="width:{width}%"></div></div>
								{/each}
							</div>
						</div>
					{:else}
						{#each ['w-12', 'w-16'] as labelWidth}
							<div>
								<div class="skeleton mb-2 h-4 {labelWidth}"></div>
								<div class="skeleton h-11 rounded-lg"></div>
							</div>
						{/each}
						<div class="skeleton h-11 rounded-lg bg-mark-300/50"></div>
					{/if}
				</div>
				{#if isTeacher}<div class="skeleton mx-auto mt-5 h-3.5 w-52"></div>{/if}
			</div>
			{#if isTeacher}
				<div class="skeleton mx-auto mt-5 h-3.5 w-28"></div>
			{:else}
				<div class="mt-5 flex justify-between"><div class="skeleton h-3.5 w-24"></div><div class="skeleton h-3.5 w-24"></div></div>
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
					<div class="flex items-center gap-3"><span class="size-10 rounded-xl bg-mark-300"></span><span class="skeleton h-5 w-24"></span></div>
					<span class="skeleton h-10 w-28 rounded-full"></span>
				</div>
				<div class="mx-auto w-full max-w-[1100px] px-5 pt-6 sm:px-8 sm:pt-10">
					<div class="mx-auto mb-10 flex flex-col items-center gap-3">
						<div class="skeleton h-12 w-80 max-w-full"></div>
						<div class="skeleton h-5 w-48"></div>
					</div>
					<div class="grid gap-6 md:grid-cols-2">
						{#each [0, 1] as _}
							<div class="card space-y-4 p-7">
								<div class="skeleton h-5 w-40"></div>
								<div class="skeleton h-9 w-56"></div>
								<div class="skeleton h-4 w-full"></div>
								<div class="skeleton h-4 w-4/5"></div>
								<div class="skeleton h-12 w-52 rounded-full"></div>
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
			<div class="skeleton h-11 w-80 max-w-full"></div>
			<div class="skeleton h-4 w-96 max-w-full"></div>
			<div class="skeleton mt-5 h-14 w-full rounded-xl"></div>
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
		<div class="skeleton mb-5 h-5 w-14"></div>
		{@render header()}
		{@render tableRows(8, 5)}
	{:else if variant === 'dashboard'}
		{@render header()}
		<div class="card mb-6 space-y-4 p-5">
			<div class="skeleton h-6 w-44"></div>
			<div class="flex gap-6">{#each { length: 4 } as _}<div class="skeleton h-12 w-16"></div>{/each}</div>
			<div class="skeleton h-2.5 rounded-full"></div>
		</div>
		{@render board()}
	{:else}
		{@render header()}
		{@render tableRows(7)}
	{/if}
</div>
