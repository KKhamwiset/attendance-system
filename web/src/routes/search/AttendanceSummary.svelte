<script lang="ts">
	// Whole-school / per-grade / per-room attendance summary over a date range, with a daily chart (public).
	import * as Collapsible from "#lib/components/ui/collapsible/index.js";
	import { Alert } from "#lib/components/ui/alert/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import type { PublicOverview, Status } from "#lib/types.js";
	import { apiClient } from "#lib/stores/api.svelte.js";
	import { classroomStore } from "#lib/stores/classrooms.svelte.js";
	import {
		addDaysToDateKey,
		formatShortThaiDate,
		fromDateKey,
		TODAY_KEY,
	} from "#lib/utils/date.js";
	import { STATUS, getAttendanceRate } from "#lib/utils/attendance.js";
	import StatusDonut from "./StatusDonut.svelte";
	import PageSkeleton from "#lib/components/ui/PageSkeleton.svelte";
	import RoomAttendanceReport from "#lib/components/report/RoomAttendanceReport.svelte";
	import { ChevronRight, LoaderCircle } from "@lucide/svelte";

	const STATUS_ORDER: Status[] = ["present", "late", "absent", "leave"];
	const RANGE_OPTIONS = [
		{ days: 1, label: "วันนี้" },
		{ days: 7, label: "7 วัน" },
		{ days: 90, label: "90 วัน" },
		{ days: 365, label: "365 วัน" },
	] as const;
	/** Longer ranges come back (and are charted) per week: a year of daily bars would be too thin to read. */
	const WEEKLY_FROM_DAYS = 90;

	/** 'all', 'grade:4' or a classroom id. */
	let { scope = $bindable("all") }: { scope?: string } = $props();
	/** The range picked, and the range the shown data was loaded for (they differ while a new range loads). */
	let rangeDays = $state<number>(7);
	let shownDays = $state<number>(7);
	const rangeStart = $derived(addDaysToDateKey(TODAY_KEY, -(shownDays - 1)));
	const isWeekly = $derived(shownDays >= WEEKLY_FROM_DAYS);

	let overview = $state<PublicOverview | null>(null);
	let isLoading = $state(true);
	let loadError = $state("");
	$effect(() => {
		const days = rangeDays;
		const from = addDaysToDateKey(TODAY_KEY, -(days - 1));
		const group = days >= WEEKLY_FROM_DAYS ? "week" : "day";
		let isCurrent = true;
		isLoading = true;
		apiClient
			.request<PublicOverview>(
				`/public/overview?from=${from}&to=${TODAY_KEY}&date=${TODAY_KEY}&group=${group}`,
			)
			.then((result) => {
				if (isCurrent) {
					overview = result;
					shownDays = days;
					loadError = "";
				}
			})
			.catch((error: Error) => {
				if (isCurrent) {
					loadError = error.message;
				}
			})
			.finally(() => {
				if (isCurrent) {
					isLoading = false;
				}
			});
		return () => {
			isCurrent = false;
		};
	});

	/** Monday of the week a date falls in (the API's weekly buckets are keyed the same way). */
	const toWeekStart = (date: string) =>
		addDaysToDateKey(date, -((fromDateKey(date).getDay() + 6) % 7));

	const grades = $derived(
		[
			...new Set(
				classroomStore.classrooms.map((classroom) => classroom.grade),
			),
		].sort(),
	);
	const classroomById = $derived(
		new Map(
			classroomStore.classrooms.map((classroom) => [
				classroom.id,
				classroom,
			]),
		),
	);
	const isInScope = (classroomId: string) => {
		if (scope === "all") {
			return true;
		}
		if (scope.startsWith("grade:")) {
			return (
				classroomById.get(classroomId)?.grade === Number(scope.slice(6))
			);
		}
		return classroomId === scope;
	};
	const scopeLabel = $derived(
		scope === "all"
			? "ทั้งโรงเรียน"
			: scope.startsWith("grade:")
				? `มัธยมศึกษาปีที่ ${scope.slice(6)}`
				: `ห้อง ${classroomById.get(scope)?.name ?? ""}`,
	);

	const emptyCounts = (): Record<Status, number> => ({
		present: 0,
		late: 0,
		absent: 0,
		leave: 0,
	});
	// The server already limited the rows to the loaded range.
	const scopedRows = $derived(
		(overview?.statusCounts ?? []).filter((row) =>
			isInScope(row.classroomId),
		),
	);
	const totals = $derived.by(() => {
		const counts = emptyCounts();
		for (const row of scopedRows) counts[row.status] += row.count;
		return counts;
	});
	const totalRecords = $derived(
		STATUS_ORDER.reduce((sum, status) => sum + totals[status], 0),
	);
	const attendanceRate = $derived(getAttendanceRate(totals));
	const checkedPeriodTotal = $derived(
		(overview?.checkedPeriodCounts ?? [])
			.filter((row) => isInScope(row.classroomId))
			.reduce((sum, row) => sum + row.count, 0),
	);

	// ----- chart: one bar per weekday, or per week (keyed by its Monday) for the long ranges -----
	const chartDays = $derived.by(() => {
		const days: {
			date: string;
			counts: Record<Status, number>;
			total: number;
		}[] = [];
		if (isWeekly) {
			for (
				let date = toWeekStart(rangeStart);
				date <= TODAY_KEY;
				date = addDaysToDateKey(date, 7)
			) {
				days.push({ date, counts: emptyCounts(), total: 0 });
			}
		} else {
			for (
				let date = rangeStart;
				date <= TODAY_KEY;
				date = addDaysToDateKey(date, 1)
			) {
				if (![0, 6].includes(fromDateKey(date).getDay())) {
					days.push({ date, counts: emptyCounts(), total: 0 });
				}
			}
		}
		const dayByDate = new Map(days.map((day) => [day.date, day]));
		for (const row of scopedRows) {
			const day = dayByDate.get(row.date);
			if (!day) {
				continue;
			}
			day.counts[row.status] += row.count;
			day.total += row.count;
		}
		return days;
	});
	/** Round the tallest day up to a tidy axis maximum. */
	const chartMax = $derived.by(() => {
		const tallest = Math.max(1, ...chartDays.map((day) => day.total));
		const step = 10 ** Math.floor(Math.log10(tallest));
		return Math.ceil(tallest / step) * step;
	});
	let hoveredDate = $state<string | null>(null);
	const hoveredDay = $derived(
		chartDays.find((day) => day.date === hoveredDate),
	);

	// ----- breakdown: per grade (whole school) or per room (one grade) -----
	const breakdownRows = $derived.by(() => {
		if (!scope.startsWith("grade:") && scope !== "all") {
			return [];
		}
		const groups = new Map<
			string,
			{
				key: string;
				label: string;
				href?: string;
				scopeValue?: string;
				counts: Record<Status, number>;
			}
		>();
		const classrooms = classroomStore.classrooms
			.filter((classroom) => isInScope(classroom.id))
			.sort(
				(first, second) =>
					first.grade - second.grade ||
					first.name.localeCompare(second.name, "th"),
			);
		for (const classroom of classrooms) {
			const key =
				scope === "all" ? `grade:${classroom.grade}` : classroom.id;
			if (!groups.has(key)) {
				groups.set(key, {
					key,
					label:
						scope === "all"
							? `ม.${classroom.grade}`
							: classroom.name,
					scopeValue: key,
					counts: emptyCounts(),
				});
			}
		}
		for (const row of scopedRows) {
			const classroom = classroomById.get(row.classroomId);
			const group = groups.get(
				scope === "all" ? `grade:${classroom?.grade}` : row.classroomId,
			);
			if (group) {
				group.counts[row.status] += row.count;
			}
		}
		return [...groups.values()].map((group) => ({
			...group,
			rate: getAttendanceRate(group.counts),
		}));
	});
	const knownRates = $derived(
		breakdownRows.flatMap((row) => (row.rate === null ? [] : [row.rate])),
	);
	/** Only flagged when the groups differ (no red mark when every group has the same rate). */
	const lowestRate = $derived(
		knownRates.length > 1 &&
			Math.min(...knownRates) < Math.max(...knownRates)
			? Math.min(...knownRates)
			: null,
	);
</script>

<section class="space-y-5" aria-labelledby="summary-title">
	<div class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h2 id="summary-title" class="text-title font-semibold">
				รายงานรวม · {scopeLabel}
			</h2>
			<p class="mt-0.5 text-body text-ink-faint">
				{shownDays === 1
					? formatShortThaiDate(TODAY_KEY)
					: `${formatShortThaiDate(rangeStart)} – ${formatShortThaiDate(TODAY_KEY)}`}
				· นับเป็นจำนวนครั้ง (นักเรียน × คาบ)
			</p>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			<Select.Root type="single" bind:value={scope}>
				<Select.Trigger class="w-auto" aria-label="ขอบเขตรายงาน">{scopeLabel}</Select.Trigger>
				<Select.Content>
					<Select.Item value="all" label="ทั้งโรงเรียน" />
					<Select.Group>
						<Select.GroupHeading>ระดับชั้น</Select.GroupHeading>
						{#each grades as grade}<Select.Item
								value="grade:{grade}"
								label="ม.{grade} ทั้งระดับ"
							/>{/each}
					</Select.Group>
					{#each grades as grade}
						<Select.Group>
							<Select.GroupHeading>ห้อง ม.{grade}</Select.GroupHeading>
							{#each classroomStore.classrooms
								.filter((classroom) => classroom.grade === grade)
								.sort( (first, second) => first.name.localeCompare(second.name, "th") ) as classroom (classroom.id)}
								<Select.Item value={classroom.id} label={classroom.name} />
							{/each}
						</Select.Group>
					{/each}
				</Select.Content>
			</Select.Root>
			<ToggleGroup.Root
				type="single"
				class="tab-strip"
				aria-label="ช่วงเวลา"
				value={String(rangeDays)}
				onValueChange={(nextDays) => (rangeDays = Number(nextDays))}
			>
				{#each RANGE_OPTIONS as option}
					<ToggleGroup.Item value={String(option.days)}>{option.label}</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
			{#if isLoading && overview}<LoaderCircle
					size={16}
					class="animate-spin text-ink-faint"
					aria-label="กำลังโหลด"
				/>{/if}
		</div>
	</div>

	{#if loadError}
		<Alert
			class="px-4 py-3"
		>
			{loadError}
		</Alert>
	{:else if !overview}
		<PageSkeleton variant="summary" />
	{:else}
		{#if totalRecords === 0}
			<p
				class="card reveal px-5 py-12 text-center text-lead text-ink-faint"
			>
				ยังไม่มีการเช็คชื่อในช่วงนี้
			</p>
		{:else}
			<div
				class="reveal grid gap-5 {chartDays.length > 1
					? 'xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
					: ''}"
			>
				<!-- Status share -->
				<div class="card p-5">
					<h3 class="text-lead font-semibold">สัดส่วนการมาเรียน</h3>
					<p class="mb-4 text-small text-ink-faint">
						{totalRecords.toLocaleString("th-TH")} ครั้ง จาก {checkedPeriodTotal.toLocaleString(
							"th-TH",
						)} คาบที่เช็คชื่อ
					</p>
					<StatusDonut counts={totals} />
				</div>
				<!-- Daily chart -->
				{#if chartDays.length > 1}
					<div class="card p-5">
						<div
							class="mb-4 flex flex-wrap items-center justify-between gap-3"
						>
							<h3 class="text-lead font-semibold">
								การเช็คชื่อ{isWeekly ? "รายสัปดาห์" : "รายวัน"}
							</h3>
							<ul
								class="flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-soft"
								aria-label="คำอธิบายสี"
							>
								{#each STATUS_ORDER as status}
									<li class="flex items-center gap-1.5">
										<span
											class="size-2.5 rounded-sm {STATUS[
												status
											].dotClass}"
										></span>{STATUS[status].label}
									</li>
								{/each}
							</ul>
						</div>
						<div class="relative flex gap-2">
							<!-- y axis -->
							<div
								class="flex h-56 w-10 flex-col justify-between text-right text-micro text-ink-faint tabular-nums"
								aria-hidden="true"
							>
								<span>
									{chartMax.toLocaleString("th-TH")}
								</span><span>
									{(chartMax / 2).toLocaleString("th-TH")}
								</span><span>0</span>
							</div>
							<div class="relative min-w-0 flex-1">
								<div
									class="pointer-events-none absolute inset-x-0 top-0 h-56 border-t border-dashed border-line"
									aria-hidden="true"
								></div>
								<div
									class="pointer-events-none absolute inset-x-0 top-28 border-t border-dashed border-line"
									aria-hidden="true"
								></div>
								<div
									class="flex h-56 items-end gap-[3px] border-b border-line-strong"
									aria-hidden="true"
								>
									{#each chartDays as day, dayIndex (day.date)}
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<div
											class="group flex h-full min-w-0 flex-1 cursor-default flex-col justify-end rounded-t-md hover:bg-page"
											onmouseenter={() =>
												(hoveredDate = day.date)}
											onmouseleave={() =>
												(hoveredDate = null)}
										>
											<div
												class="bar-rise mx-auto flex w-full max-w-10 flex-col-reverse gap-[2px]"
												style="height:{(day.total /
													chartMax) *
													100}%;animation-delay:{Math.min(
													dayIndex,
													20,
												) * 35}ms"
											>
												{#each STATUS_ORDER as status}
													{#if day.counts[status]}
														<div
															class="{STATUS[
																status
															]
																.dotClass} min-h-[2px] last:rounded-t"
															style="flex:{day
																.counts[
																status
															]} 1 0"
														></div>
													{/if}
												{/each}
											</div>
										</div>
									{/each}
								</div>
								<div
									class="mt-1.5 flex gap-[3px] text-center text-micro text-ink-faint"
									aria-hidden="true"
								>
									{#each chartDays as day, index (day.date)}
										<span class="min-w-0 flex-1 truncate">
											{#if chartDays.length <= 7 || index % 5 === 0 || index === chartDays.length - 1}{fromDateKey(
													day.date,
												).toLocaleDateString("th-TH", {
													day: "numeric",
													month: "short",
												})}{/if}
										</span>
									{/each}
								</div>
								{#if hoveredDay}
									{@const dayRate = getAttendanceRate(
										hoveredDay.counts,
									)}
									<div
										class="pointer-events-none absolute top-0 z-10 w-48 -translate-x-1/2 rounded-lg bg-ink px-3 py-2.5 text-caption text-white shadow-lg"
										style="left:clamp(6rem, {((chartDays.indexOf(
											hoveredDay,
										) +
											0.5) /
											chartDays.length) *
											100}%, calc(100% - 6rem))"
									>
										<p class="font-semibold">
											{isWeekly
												? `สัปดาห์ ${formatShortThaiDate(hoveredDay.date)}`
												: formatShortThaiDate(
														hoveredDay.date,
													)}
										</p>
										{#if hoveredDay.total}
											{#each STATUS_ORDER as status}
												<p
													class="mt-1 flex items-center gap-2"
												>
													<span
														class="size-2 rounded-full {STATUS[
															status
														].dotClass}"
													></span>{STATUS[status]
														.label}<span
														class="ml-auto tabular-nums"
													>
														{hoveredDay.counts[
															status
														]}
													</span>
												</p>
											{/each}
											<p
												class="mt-1.5 border-t border-white/15 pt-1.5"
											>
												มาเรียน {dayRate}%
											</p>
										{:else}<p class="mt-1 text-white/70">
												ไม่มีการเช็คชื่อ
											</p>{/if}
									</div>
								{/if}
							</div>
						</div>
						<!-- the bars' numbers as a table: for screen readers, and for phones where there is no hover card -->
						<Collapsible.Root class="group/numbers mt-3 border-t border-line pt-2">
							<Collapsible.Trigger
								class="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-2 text-small font-medium text-ink-soft hover:text-ink"
							>
								<ChevronRight size={16} class="transition-transform group-data-[state=open]/numbers:rotate-90" />ดูตัวเลข{isWeekly ? "รายสัปดาห์" : "รายวัน"}
							</Collapsible.Trigger>
							<Collapsible.Content>
								<div class="mt-2 max-h-72 overflow-auto rounded-lg border border-line">
									<Table.Root class="w-full text-small">
										<caption class="sr-only">จำนวนการเช็คชื่อ{isWeekly ? "รายสัปดาห์" : "รายวัน"} แยกตามสถานะ</caption>
										<Table.Header class="sticky top-0">
											<Table.Row>
												<Table.Head scope="col" class="bg-page py-2">{isWeekly ? "สัปดาห์" : "วันที่"}</Table.Head>
												{#each STATUS_ORDER as status}<Table.Head scope="col" class="bg-page py-2 text-right">{STATUS[status].label}</Table.Head>{/each}
												<Table.Head scope="col" class="bg-page py-2 text-right">อัตรามาเรียน</Table.Head>
											</Table.Row>
										</Table.Header>
										<Table.Body class="divide-y divide-line">
											{#each chartDays as day (day.date)}
												<Table.Row>
													<Table.Head variant="plain" scope="row" class="px-4 py-2 text-left font-medium whitespace-nowrap text-ink max-sm:px-3">
														{isWeekly ? `สัปดาห์ ${formatShortThaiDate(day.date)}` : formatShortThaiDate(day.date)}
													</Table.Head>
													{#each STATUS_ORDER as status}<Table.Cell variant="plain" class="px-4 py-2 text-right text-ink-soft tabular-nums max-sm:px-3">{day.counts[status].toLocaleString("th-TH")}</Table.Cell>{/each}
													<Table.Cell variant="plain" class="px-4 py-2 text-right font-medium text-ink tabular-nums max-sm:px-3">{day.total ? `${getAttendanceRate(day.counts)}%` : "–"}</Table.Cell>
												</Table.Row>
											{/each}
										</Table.Body>
									</Table.Root>
								</div>
							</Collapsible.Content>
						</Collapsible.Root>
					</div>
				{/if}
			</div>
			<!-- Breakdown: one small donut per grade (whole school) or per room (one grade) -->
			{#if breakdownRows.length}
				<div class="card p-5">
					<h3 class="mb-4 text-lead font-semibold">
						{scope === "all" ? "แยกตามระดับชั้น" : "แยกตามห้อง"}
						<span class="text-small font-normal text-ink-faint">
							· {scope === "all"
								? "กดการ์ดเพื่อดูแต่ละห้องในระดับชั้นนั้น"
								: "กดการ์ดเพื่อดูรายชื่อนักเรียนและตารางเรียนของห้อง"}
						</span>
					</h3>
					<div
						class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6"
					>
						{#each breakdownRows as row (row.key)}
							{@const isLowest =
								lowestRate !== null && row.rate === lowestRate}
							<!-- reads as a button even without hover (phones): a raised edge, and a footer that says where it goes -->
							<button
								class="group flex flex-col items-center gap-2 rounded-xl border px-3 pt-3 pb-2 shadow-[0_2px_0_var(--color-line-strong)] transition-[translate,box-shadow,border-color] hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_3px_0_var(--color-ink)] active:translate-y-0 active:shadow-none {isLowest
									? 'border-absent/40 bg-absent-50/60'
									: 'border-line bg-white'}"
								onclick={() => (scope = row.scopeValue!)}
								title="ดู{scope === 'all'
									? 'ระดับ'
									: 'ห้อง'} {row.label}"
							>
								<span
									class="font-display text-title font-semibold text-ink"
								>
									{row.label}
								</span>
								<StatusDonut
									counts={row.counts}
									size={120}
									showLegend={false}
								/>
								<span
									class="text-small {isLowest
										? 'text-absent-ink'
										: 'text-ink-faint'}"
								>
									ขาด {row.counts.absent} ครั้ง
								</span>
								<span
									class="flex w-full items-center justify-center gap-0.5 border-t whitespace-nowrap border-line pt-2 text-small font-medium text-ink"
								>
									{scope === "all" ? "ดูรายห้อง" : "ดูรายชื่อ"}
									<ChevronRight
										size={16}
										class="transition-transform group-hover:translate-x-0.5"
									/>
								</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}
		{/if}
		{#if !scope.startsWith("grade:") && scope !== "all"}
			<RoomAttendanceReport classroomId={scope} embedded />
		{/if}
	{/if}
</section>
