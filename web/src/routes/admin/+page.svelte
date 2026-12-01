<script lang="ts">
	import {
		app,
		STATUS,
		TODAY,
		countStatuses,
		formatThaiDate,
		getAttendanceRate,
		getCurrentPeriod,
		getPeriod,
		type Status
	} from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import StatusBar from '#lib/components/StatusBar.svelte';
	import {
		AlertTriangle,
		ChevronRight,
		CircleCheck,
		ExternalLink,
		FileSpreadsheet,
		Building2,
		Users,
		GraduationCap,
		BookOpen
	} from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const currentPeriodNumber = getCurrentPeriod();
	const currentPeriod = currentPeriodNumber ? getPeriod(currentPeriodNumber) : null;

	// Today's aggregate attendance across all checked sessions
	const todayStatuses = $derived(app.sessions.flatMap((session) => Object.values(session.records)));
	const todayCounts = $derived(countStatuses(todayStatuses));
	const todayAttendanceRate = $derived(getAttendanceRate(todayCounts));
	const totalPossibleSessions = $derived(app.classrooms.length * app.periods.length);
	const checkedRoomIds = $derived(new Set(app.sessions.map((session) => session.classroomId)));

	// Attention items for the school office
	const teachersNeedingPin = $derived(app.teachers.filter((teacher) => !teacher.hasPin || teacher.locked));
	const readyTeacherCount = $derived(app.teachers.length - teachersNeedingPin.length);
	const roomsWithoutHomeroom = $derived(app.classrooms.filter((classroom) => classroom.homeroomTeacherIds.length === 0));
	const emptyRooms = $derived(app.classrooms.filter((classroom) => app.getStudentsInClassroom(classroom.id).length === 0));
	const hasAttentionItems = $derived(teachersNeedingPin.length > 0 || roomsWithoutHomeroom.length > 0 || emptyRooms.length > 0);

	// Per-classroom status rows for today
	const classroomRows = $derived.by(() =>
		[...app.classrooms]
			.sort((first, second) => first.name.localeCompare(second.name, 'th'))
			.map((classroom) => {
				const sessionsByPeriod = new Map(
					app.sessions.filter((session) => session.classroomId === classroom.id).map((session) => [session.period, session])
				);
				const statuses = [...sessionsByPeriod.values()].flatMap((session) => Object.values(session.records));
				const counts = countStatuses(statuses);
				return {
					classroom,
					studentCount: app.getStudentsInClassroom(classroom.id).length,
					sessionsByPeriod,
					checkedCount: sessionsByPeriod.size,
					absentCount: counts.absent,
					lateCount: counts.late
				};
			})
	);

	type RoomFilter = 'all' | 'unchecked' | 'issues';
	let roomFilter = $state<RoomFilter>('all');
	const uncheckedRoomsCount = $derived(classroomRows.filter((row) => row.checkedCount < app.periods.length).length);
	const roomsWithIssuesCount = $derived(classroomRows.filter((row) => row.absentCount > 0 || row.lateCount > 0).length);
	const filteredRoomRows = $derived.by(() => {
		if (roomFilter === 'unchecked') return classroomRows.filter((row) => row.checkedCount < app.periods.length);
		if (roomFilter === 'issues') return classroomRows.filter((row) => row.absentCount > 0 || row.lateCount > 0);
		return classroomRows;
	});

	// Latest recorded sessions today
	const recentSessions = $derived.by(() =>
		[...app.sessions]
			.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
			.slice(0, 6)
			.map((session) => {
				const counts = countStatuses(Object.values(session.records));
				const total = Object.keys(session.records).length;
				return {
					session,
					classroom: app.getClassroom(session.classroomId),
					presentOrLate: counts.present + counts.late,
					absentCount: counts.absent,
					total
				};
			})
	);

	function formatTime(iso: string) {
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) return '—';
		return date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
	}
</script>

<svelte:head><title>ภาพรวมระบบ · ผู้ดูแลระบบ</title></svelte:head>

<PageHeader
	title="ภาพรวมระบบ"
	subtitle={currentPeriod ? `${formatThaiDate(TODAY)} · คาบ ${currentPeriod.number} (${currentPeriod.start}–${currentPeriod.end})` : formatThaiDate(TODAY)}
>
	{#snippet actions()}
		<a href="/" class="btn-ghost"><ExternalLink size={16} />รายงานสาธารณะ</a>
		<a href="/admin/import" class="btn-primary"><FileSpreadsheet size={16} />นำเข้าจาก Excel</a>
	{/snippet}
</PageHeader>

{#if hasAttentionItems}
	<section class="card mb-6 overflow-hidden border-rose-200" aria-label="รายการที่ต้องดำเนินการ">
		<div class="flex items-center gap-2 border-b border-rose-100 bg-rose-50/70 px-5 py-3 text-[14px] font-semibold text-rose-800">
			<AlertTriangle size={16} />รายการที่ควรตรวจสอบ
		</div>
		<ul class="divide-y divide-line">
			{#if teachersNeedingPin.length}
				<li>
					<a href="/admin/teachers" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-[15px] text-ink">
							ครูที่ยังไม่ตั้ง PIN หรือถูกล็อก
							<span class="ml-1 text-[14px] text-ink-faint">({teachersNeedingPin.slice(0, 3).map((t) => t.name).join(', ')}{teachersNeedingPin.length > 3 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<span class="chip bg-rose-50 text-rose-700 ring-rose-200">{teachersNeedingPin.length} คน</span>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
			{#if roomsWithoutHomeroom.length}
				<li>
					<a href="/admin/rooms" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-[15px] text-ink">
							ห้องเรียนที่ยังไม่กำหนดครูประจำชั้น
							<span class="ml-1 text-[14px] text-ink-faint">({roomsWithoutHomeroom.slice(0, 4).map((r) => r.name).join(', ')}{roomsWithoutHomeroom.length > 4 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">{roomsWithoutHomeroom.length} ห้อง</span>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
			{#if emptyRooms.length}
				<li>
					<a href="/admin/rooms" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-[15px] text-ink">
							ห้องเรียนที่ยังไม่มีรายชื่อนักเรียน
							<span class="ml-1 text-[14px] text-ink-faint">({emptyRooms.slice(0, 4).map((r) => r.name).join(', ')}{emptyRooms.length > 4 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">{emptyRooms.length} ห้อง</span>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
		</ul>
	</section>
{/if}

<!-- Today's attendance overview + school inventory strip -->
<section class="card mb-6 overflow-hidden">
	<div class="p-5">
		<div class="flex flex-wrap items-start justify-between gap-4">
			<div>
				<h2 class="text-[20px] font-semibold">การเช็คชื่อวันนี้</h2>
				<p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-ink-faint">
					<span>เช็คแล้ว <span class="font-semibold text-ink tabular-nums">{app.sessions.length}/{totalPossibleSessions}</span> คาบ</span>
					<span>·</span>
					<span>บันทึกแล้ว <span class="font-semibold text-ink tabular-nums">{checkedRoomIds.size}/{app.classrooms.length}</span> ห้อง</span>
					{#if !hasAttentionItems && app.teachers.length > 0}
						<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200"><CircleCheck size={12} />ข้อมูลระบบพร้อมใช้งาน</span>
					{/if}
				</p>
			</div>
			<div class="text-left sm:text-right">
				<p class="field-label">อัตราการมาเรียนวันนี้</p>
				<p class="figure text-[32px] leading-tight {todayAttendanceRate === null ? 'text-ink-faint' : ''}">
					{todayAttendanceRate === null ? '—' : `${todayAttendanceRate}%`}
				</p>
			</div>
		</div>

		<div class="mt-5 flex flex-wrap items-end justify-between gap-4">
			<dl class="flex flex-wrap gap-6">
				{#each STATUS_ORDER as status}
					<div>
						<dt class="flex items-center gap-1.5 text-[13px] text-ink-faint">
							<span class="size-1.5 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}
						</dt>
						<dd class="figure text-[26px] leading-tight {todayCounts[status] === 0 ? 'text-ink-faint' : ''}">{todayCounts[status]}</dd>
					</div>
				{/each}
			</dl>
			<p class="text-[14px] text-ink-faint">นับจาก {todayStatuses.length} รายการเช็คชื่อวันนี้</p>
		</div>
		<div class="mt-3"><StatusBar counts={todayCounts} height="h-2.5" /></div>
	</div>

	<div class="grid grid-cols-2 divide-y divide-line border-t border-line bg-page/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
		<a href="/admin/rooms" class="group px-5 py-4 transition-colors hover:bg-page">
			<span class="field-label flex items-center gap-1.5"><Building2 size={14} />ห้องเรียน</span>
			<span class="figure mt-1 block text-[24px] group-hover:text-brand-700">{app.classrooms.length}</span>
			<span class="text-[13px] text-ink-faint">จัดการห้องและครูประจำชั้น</span>
		</a>
		<a href="/admin/rooms" class="group border-l border-line px-5 py-4 transition-colors hover:bg-page sm:border-l-0">
			<span class="field-label flex items-center gap-1.5"><Users size={14} />นักเรียน</span>
			<span class="figure mt-1 block text-[24px] group-hover:text-brand-700">{app.students.length}</span>
			<span class="text-[13px] text-ink-faint">รวมทุกห้องในระบบ</span>
		</a>
		<a href="/admin/teachers" class="group px-5 py-4 transition-colors hover:bg-page">
			<span class="field-label flex items-center gap-1.5"><GraduationCap size={14} />ครูผู้สอน</span>
			<span class="figure mt-1 block text-[24px] group-hover:text-brand-700">{app.teachers.length}</span>
			<span class="text-[13px] {teachersNeedingPin.length ? 'font-medium text-rose-700' : 'text-ink-faint'}">
				{teachersNeedingPin.length ? `รอตั้ง PIN / ล็อก ${teachersNeedingPin.length} คน` : `พร้อมใช้ PIN ${readyTeacherCount}/${app.teachers.length}`}
			</span>
		</a>
		<a href="/admin/subjects" class="group border-l border-line px-5 py-4 transition-colors hover:bg-page sm:border-l-0">
			<span class="field-label flex items-center gap-1.5"><BookOpen size={14} />รายวิชา</span>
			<span class="figure mt-1 block text-[24px] group-hover:text-brand-700">{app.subjects.length}</span>
			<span class="text-[13px] text-ink-faint">รายการแนะนำตามระดับชั้น</span>
		</a>
	</div>
</section>

<!-- Per-classroom progress today -->
<section class="card mb-6 overflow-hidden">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
		<div>
			<h2 class="text-[18px] font-semibold">สถานะการเช็คชื่อรายห้องวันนี้</h2>
			<p class="text-[14px] text-ink-faint">คลิกที่ห้องเพื่อเปิดดูรายงานรายคาบของวันนี้</p>
		</div>
		<div class="tab-strip" role="tablist" aria-label="ตัวกรองห้องเรียน">
			<button role="tab" aria-selected={roomFilter === 'all'} onclick={() => (roomFilter = 'all')} class="tab px-3 {roomFilter === 'all' ? 'tab-active' : ''}">
				ทั้งหมด<span class="count {roomFilter === 'all' ? 'count-active' : ''}">{classroomRows.length}</span>
			</button>
			<button
				role="tab"
				aria-selected={roomFilter === 'unchecked'}
				onclick={() => (roomFilter = 'unchecked')}
				class="tab px-3 {roomFilter === 'unchecked' ? 'tab-active' : ''}"
			>
				ยังไม่ครบ 7 คาบ<span class="count {roomFilter === 'unchecked' ? 'count-active' : ''}">{uncheckedRoomsCount}</span>
			</button>
			<button
				role="tab"
				aria-selected={roomFilter === 'issues'}
				onclick={() => (roomFilter = 'issues')}
				class="tab px-3 {roomFilter === 'issues' ? 'tab-active' : ''}"
			>
				มีขาด/สาย<span class="count {roomFilter === 'issues' ? 'count-active' : ''}">{roomsWithIssuesCount}</span>
			</button>
		</div>
	</div>

	<!-- Mobile stacked rows -->
	<ul class="divide-y divide-line sm:hidden">
		{#each filteredRoomRows as row (row.classroom.id)}
			<li class="px-4 py-3.5">
				<div class="flex items-start justify-between gap-3">
					<div class="min-w-0">
						<a href="/report/room/{row.classroom.id}" class="text-[17px] font-semibold text-ink hover:text-brand-700 hover:underline">{row.classroom.name}</a>
						<p class="mt-0.5 text-[14px] text-ink-faint">{row.classroom.room} · {row.studentCount} คน</p>
					</div>
					<span class="mono shrink-0 text-[14px] font-medium text-ink-soft">{row.checkedCount}/{app.periods.length} คาบ</span>
				</div>
				<div class="mt-2.5 grid grid-cols-7 gap-1.5" aria-label="คาบที่เช็คแล้ว">
					{#each app.periods as period}
						{@const session = row.sessionsByPeriod.get(period.number)}
						<span
							title={session ? `คาบ ${period.number} · ${session.subjectCode} (${session.recordedBy ?? '—'})` : `คาบ ${period.number} · ยังไม่เช็ค`}
							class="flex h-8 items-center justify-center rounded-md text-[13px] font-semibold tabular-nums {session
								? 'bg-emerald-600 text-white'
								: period.number === currentPeriodNumber
									? 'border border-mark-400 bg-mark-50 text-ink'
									: 'bg-page text-ink-faint'}">{period.number}</span
						>
					{/each}
				</div>
				{#if row.absentCount > 0 || row.lateCount > 0}
					<div class="mt-2.5 flex flex-wrap items-center gap-1.5">
						{#if row.absentCount > 0}<span class="chip bg-rose-50 text-rose-700 ring-rose-200">ขาด {row.absentCount}</span>{/if}
						{#if row.lateCount > 0}<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">สาย {row.lateCount}</span>{/if}
					</div>
				{/if}
			</li>
		{:else}
			<li class="px-4 py-10 text-center text-[15px] text-ink-faint">ไม่พบห้องเรียนในตัวกรองนี้</li>
		{/each}
	</ul>

	<!-- Desktop/tablet table -->
	<div class="hidden overflow-x-auto sm:block">
		<table class="w-full">
			<thead>
				<tr>
					<th class="th whitespace-nowrap">ห้อง</th>
					<th class="th whitespace-nowrap">สถานที่</th>
					<th class="th whitespace-nowrap">คาบ 1–7</th>
					<th class="th whitespace-nowrap">เช็คแล้ว</th>
					<th class="th whitespace-nowrap">ขาด / สาย</th>
					<th class="th w-28"></th>
				</tr>
			</thead>
			<tbody class="divide-y divide-line">
				{#each filteredRoomRows as row (row.classroom.id)}
					<tr class="hover:bg-page/70">
						<td class="td whitespace-nowrap">
							<a href="/report/room/{row.classroom.id}" class="font-semibold text-ink hover:text-brand-700 hover:underline">{row.classroom.name}</a>
							<span class="ml-1.5 text-[13px] text-ink-faint tabular-nums">{row.studentCount} คน</span>
						</td>
						<td class="td whitespace-nowrap text-ink-soft">{row.classroom.room}</td>
						<td class="td">
							<div class="flex items-center gap-1.5">
								{#each app.periods as period}
									{@const session = row.sessionsByPeriod.get(period.number)}
									<span
										title={session ? `คาบ ${period.number} · ${session.subjectCode} (${session.recordedBy ?? '—'})` : `คาบ ${period.number} · ยังไม่เช็ค`}
										class="flex size-8 items-center justify-center rounded-md text-[13px] font-semibold tabular-nums {session
											? 'bg-emerald-600 text-white'
											: period.number === currentPeriodNumber
												? 'border border-mark-400 bg-mark-50 text-ink'
												: 'bg-page text-ink-faint'}">{period.number}</span
									>
								{/each}
							</div>
						</td>
						<td class="td mono whitespace-nowrap text-ink-soft">{row.checkedCount}/{app.periods.length}</td>
						<td class="td whitespace-nowrap">
							{#if row.absentCount > 0 || row.lateCount > 0}
								<div class="flex items-center gap-1.5">
									{#if row.absentCount > 0}<span class="chip bg-rose-50 text-rose-700 ring-rose-200">ขาด {row.absentCount}</span>{/if}
									{#if row.lateCount > 0}<span class="chip bg-mark-50 text-mark-700 ring-mark-400/40">สาย {row.lateCount}</span>{/if}
								</div>
							{:else}
								<span class="text-ink-faint">—</span>
							{/if}
						</td>
						<td class="td text-right whitespace-nowrap">
							<a href="/report/room/{row.classroom.id}" class="inline-flex items-center gap-1 text-[14px] font-medium text-brand-600 hover:underline">
								ดูรายงาน<ChevronRight size={15} />
							</a>
						</td>
					</tr>
				{:else}
					<tr><td colspan="6" class="px-4 py-10 text-center text-[15px] text-ink-faint">ไม่พบห้องเรียนในตัวกรองนี้</td></tr>
				{/each}
			</tbody>
		</table>
	</div>
</section>

<!-- Recent sessions today -->
<section class="card overflow-hidden">
	<div class="border-b border-line px-5 py-3.5">
		<h2 class="text-[18px] font-semibold">การเช็คชื่อล่าสุดวันนี้</h2>
	</div>
	{#if recentSessions.length}
		<ul class="divide-y divide-line">
			{#each recentSessions as item (item.session.id)}
				<li>
					<a href="/report/room/{item.session.classroomId}" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<div class="flex min-w-0 items-center gap-3">
							<span class="mono shrink-0 rounded-md bg-page px-2 py-1 text-[13px] font-medium text-ink-soft">{formatTime(item.session.updatedAt)}</span>
							<div class="min-w-0">
								<p class="truncate text-[15px] font-medium text-ink">
									ห้อง {item.classroom?.name ?? '—'} · คาบ {item.session.period}
									<span class="mono ml-1 text-ink-soft">{item.session.subjectCode}</span>
								</p>
								<p class="text-[13px] text-ink-faint">โดย {item.session.recordedBy ?? '—'}</p>
							</div>
						</div>
						<div class="flex items-center gap-2">
							<span class="chip bg-emerald-50 text-emerald-700 ring-emerald-200 tabular-nums">มา {item.presentOrLate}/{item.total}</span>
							{#if item.absentCount > 0}
								<span class="chip bg-rose-50 text-rose-700 ring-rose-200 tabular-nums">ขาด {item.absentCount}</span>
							{/if}
							<ChevronRight size={16} class="text-ink-faint" />
						</div>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="px-5 py-10 text-center text-[15px] text-ink-faint">วันนี้ยังไม่มีการบันทึกการเช็คชื่อ</p>
	{/if}
</section>
