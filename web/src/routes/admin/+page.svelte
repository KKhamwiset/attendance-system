<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { Status } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { STATUS, countStatuses, formatPeriodLabel, getAttendanceRate, isHomeroomPeriod } from '#lib/utils/attendance.js';
	import { TODAY, formatThaiDate } from '#lib/utils/date.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import StatusBar from '#lib/components/ui/StatusBar.svelte';
	import CheckStatusBoard from '#lib/components/report/CheckStatusBoard.svelte';
	import SessionPhotoModal from '#lib/components/report/SessionPhotoModal.svelte';
	import { AlertTriangle, Camera, Check, ChevronRight, CircleAlert, ExternalLink, FileSpreadsheet } from '@lucide/svelte';

	const STATUS_ORDER: Status[] = ['present', 'late', 'absent', 'leave'];
	const currentPeriodNumber = academicStore.getCurrentPeriod();
	const currentPeriod = currentPeriodNumber !== undefined ? academicStore.getPeriod(currentPeriodNumber) : null;

	// Today's aggregate attendance across all checked sessions
	const todayStatuses = $derived(attendanceStore.sessions.flatMap((session) => Object.values(session.records)));
	const todayCounts = $derived(countStatuses(todayStatuses));
	const todayAttendanceRate = $derived(getAttendanceRate(todayCounts));
	const totalPossibleSessions = $derived(classroomStore.classrooms.length * academicStore.periods.length);
	const checkedRoomIds = $derived(new Set(attendanceStore.sessions.map((session) => session.classroomId)));

	// Attention items for the school office
	const teachersNeedingPin = $derived(teacherStore.teachers.filter((teacher) => !teacher.hasPin || teacher.locked));
	const roomsWithoutHomeroom = $derived(classroomStore.classrooms.filter((classroom) => classroom.homeroomTeacherIds.length === 0));
	const emptyRooms = $derived(classroomStore.classrooms.filter((classroom) => studentStore.getByClassroom(classroom.id).length === 0));
	const hasAttentionItems = $derived(teachersNeedingPin.length > 0 || roomsWithoutHomeroom.length > 0 || emptyRooms.length > 0);

	// Latest recorded sessions today
	const recentSessions = $derived.by(() =>
		[...attendanceStore.sessions]
			.sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
			.slice(0, 6)
			.map((session) => {
				const counts = countStatuses(Object.values(session.records));
				const total = Object.keys(session.records).length;
				return {
					session,
					classroom: classroomStore.getById(session.classroomId),
					presentOrLate: counts.present + counts.late,
					absentCount: counts.absent,
					total
				};
			})
	);

	let viewingPhoto = $state<{ sessionId: string; title: string; subtitle: string } | null>(null);
	let isPhotoModalOpen = $state(false);
	function openSessionPhoto(event: MouseEvent, item: (typeof recentSessions)[number]) {
		event.preventDefault();
		event.stopPropagation();
		viewingPhoto = {
			sessionId: item.session.id,
			title: `ห้อง ${item.classroom?.name ?? '—'} · ${formatPeriodLabel(item.session.period)}`,
			subtitle: `${formatThaiDate(TODAY)} · โดย ${item.session.recordedBy ?? '—'}`
		};
		isPhotoModalOpen = true;
	}

	function formatTime(iso: string) {
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) {
			return '—';
		}
		return date.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false });
	}
</script>

<svelte:head><title>ภาพรวมระบบ · ผู้ดูแลระบบ</title></svelte:head>

<PageHeader
	title="ภาพรวมระบบ"
	subtitle={currentPeriod ? `${formatThaiDate(TODAY)} · ${formatPeriodLabel(currentPeriod.number)} (${currentPeriod.start}–${currentPeriod.end})` : formatThaiDate(TODAY)}
>
	{#snippet actions()}
		<Button variant="outline" href="/at-risk"><AlertTriangle size={16} />นักเรียนเสี่ยง มส.</Button>
		<Button variant="outline" href="/search"><ExternalLink size={16} />รายงานสาธารณะ</Button>
		<Button href="/admin/import"><FileSpreadsheet size={16} />นำเข้าจาก Excel</Button>
	{/snippet}
</PageHeader>

{#if hasAttentionItems}
	<section class="card mb-6 overflow-hidden border-absent-200" aria-label="รายการที่ต้องดำเนินการ">
		<div class="flex items-center gap-2 border-b border-absent-100 bg-absent-50/70 px-5 py-3 text-small font-semibold text-absent-ink">
			<AlertTriangle size={16} />รายการที่ควรตรวจสอบ
		</div>
		<ul class="divide-y divide-line">
			{#if teachersNeedingPin.length}
				<li>
					<a href="/admin/teachers" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-body text-ink">
							ครูที่ยังไม่ตั้ง PIN หรือถูกล็อก
							<span class="ml-1 text-small text-ink-faint">({teachersNeedingPin.slice(0, 3).map((t) => t.name).join(', ')}{teachersNeedingPin.length > 3 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<Badge variant="destructive"><CircleAlert size={13} class="shrink-0 text-absent" />{teachersNeedingPin.length} คน</Badge>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
			{#if roomsWithoutHomeroom.length}
				<li>
					<a href="/admin/rooms" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-body text-ink">
							ห้องเรียนที่ยังไม่กำหนดครูที่ปรึกษา
							<span class="ml-1 text-small text-ink-faint">({roomsWithoutHomeroom.slice(0, 4).map((r) => r.name).join(', ')}{roomsWithoutHomeroom.length > 4 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<Badge><CircleAlert size={13} class="shrink-0 text-late" />{roomsWithoutHomeroom.length} ห้อง</Badge>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
			{#if emptyRooms.length}
				<li>
					<a href="/admin/rooms" class="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<span class="min-w-0 text-body text-ink">
							ห้องเรียนที่ยังไม่มีรายชื่อนักเรียน
							<span class="ml-1 text-small text-ink-faint">({emptyRooms.slice(0, 4).map((r) => r.name).join(', ')}{emptyRooms.length > 4 ? '…' : ''})</span>
						</span>
						<span class="flex shrink-0 items-center gap-2">
							<Badge><CircleAlert size={13} class="shrink-0 text-late" />{emptyRooms.length} ห้อง</Badge>
							<ChevronRight size={17} class="text-ink-faint" />
						</span>
					</a>
				</li>
			{/if}
		</ul>
	</section>
{/if}

<!-- Today's attendance -->
<section class="card mb-6 p-5">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h2 class="text-title font-semibold">การเช็คชื่อวันนี้</h2>
			<p class="mt-1 text-body text-ink-faint">
				เช็คแล้ว <span class="font-semibold text-ink tabular-nums">{attendanceStore.sessions.length}/{totalPossibleSessions}</span> คาบ · บันทึกแล้ว
				<span class="font-semibold text-ink tabular-nums">{checkedRoomIds.size}/{classroomStore.classrooms.length}</span> ห้อง
			</p>
		</div>
		<div class="text-left sm:text-right">
			<p class="field-label">อัตราการมาเรียนวันนี้</p>
			<p class="figure text-[32px] leading-tight {todayAttendanceRate === null ? 'text-ink-faint' : ''}">
				{todayAttendanceRate === null ? '—' : `${todayAttendanceRate}%`}
			</p>
		</div>
	</div>
	<dl class="mt-5 flex flex-wrap gap-6">
		{#each STATUS_ORDER as status}
			<div>
				<dt class="flex items-center gap-1.5 text-small text-ink-faint">
					<span class="size-2 rounded-full {STATUS[status].dotClass}"></span>{STATUS[status].label}
				</dt>
				<dd class="figure text-display leading-tight {todayCounts[status] === 0 ? 'text-ink-faint' : ''}">{todayCounts[status]}</dd>
			</div>
		{/each}
	</dl>
	<div class="mt-3"><StatusBar counts={todayCounts} height="h-2.5" /></div>
</section>

<!-- Same room x period board as the public home page -->
<div class="mb-6"><CheckStatusBoard /></div>

<!-- Recent sessions today -->
<section class="card overflow-hidden">
	<div class="border-b border-line px-5 py-3.5">
		<h2 class="text-title font-semibold">การเช็คชื่อล่าสุดวันนี้</h2>
	</div>
	{#if recentSessions.length}
		<ul class="divide-y divide-line">
			{#each recentSessions as item (item.session.id)}
				<li>
					<a href="/report/room/{item.session.classroomId}" class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-page/70">
						<div class="flex min-w-0 items-center gap-3">
							<span class="mono shrink-0 rounded-md bg-page px-2 py-1 text-caption font-medium text-ink-soft">{formatTime(item.session.updatedAt)}</span>
							<div class="min-w-0">
								<p class="truncate text-body font-medium text-ink">
									ห้อง {item.classroom?.name ?? '—'} · {formatPeriodLabel(item.session.period)}
									{#if !isHomeroomPeriod(item.session.period)}
										<span class="mono ml-1 text-ink-soft">{item.session.subjectCode}</span>
									{/if}
								</p>
								<p class="text-caption text-ink-faint">โดย {item.session.recordedBy ?? '—'}</p>
							</div>
						</div>
						<div class="flex items-center gap-2">
							{#if item.session.hasPhoto}
								<Button
									variant="row"
									onclick={(event) => openSessionPhoto(event, item)}
									title="ดูรูปประกอบการเช็คชื่อ"
								>
									<Camera size={13} class="shrink-0 text-brand-700" />รูปแนบ
								</Button>
							{/if}
							<Badge class="tabular-nums"><Check size={13} class="shrink-0 text-present" />มา {item.presentOrLate}/{item.total}</Badge>
							{#if item.absentCount > 0}
								<Badge variant="destructive" class="tabular-nums"><CircleAlert size={13} class="shrink-0 text-absent" />ขาด {item.absentCount}</Badge>
							{/if}
							<ChevronRight size={16} class="text-ink-faint" />
						</div>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="px-5 py-10 text-center text-body text-ink-faint">วันนี้ยังไม่มีการบันทึกการเช็คชื่อ</p>
	{/if}
</section>

<SessionPhotoModal
	bind:open={isPhotoModalOpen}
	sessionId={viewingPhoto?.sessionId ?? null}
	title={viewingPhoto?.title ?? 'รูปประกอบการเช็คชื่อ'}
	subtitle={viewingPhoto?.subtitle ?? ''}
/>
