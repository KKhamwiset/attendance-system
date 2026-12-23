<script lang="ts">
	import * as Collapsible from '#lib/components/ui/collapsible/index.js';
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import type { AuditLogEntry, Status } from '#lib/types.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { STATUS } from '#lib/utils/attendance.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { History, LoaderCircle, ChevronDown, ShieldCheck } from '@lucide/svelte';

	const CATEGORIES: { value: string; label: string }[] = [
		{ value: '', label: 'ทุกประเภท' },
		{ value: 'attendance', label: 'การเช็คชื่อ' },
		{ value: 'student', label: 'นักเรียน' },
		{ value: 'classroom', label: 'ห้องเรียน' },
		{ value: 'teacher', label: 'ครู' },
		{ value: 'subject', label: 'รายวิชา' },
		{ value: 'period', label: 'คาบเรียน' },
		{ value: 'calendar', label: 'ภาคเรียน / วันหยุด' },
		{ value: 'leave', label: 'ใบลา' },
		{ value: 'behavior', label: 'ความประพฤติ' },
		{ value: 'face', label: 'สแกนใบหน้า' },
		{ value: 'import', label: 'นำเข้าจาก Excel' },
		{ value: 'school', label: 'ข้อมูลโรงเรียน' },
		{ value: 'staff_leave', label: 'การลาของครู' },
		{ value: 'substitution', label: 'สอนแทน' },
		{ value: 'budget', label: 'งบประมาณโครงการ' }
	];

	let category = $state('');
	let classroomId = $state('');
	let entries = $state<AuditLogEntry[]>([]);
	let nextCursor = $state<string | null>(null);
	let isLoading = $state(true);
	let isLoadingMore = $state(false);
	let errorMessage = $state('');

	const sortedClassrooms = $derived([...classroomStore.classrooms].sort((first, second) => first.name.localeCompare(second.name, 'th')));

	// Reload from the newest entry whenever a filter changes.
	$effect(() => {
		const filters = { category, classroomId };
		let isCurrent = true;
		isLoading = true;
		errorMessage = '';
		attendanceStore
			.loadAuditLogs(filters)
			.then((page) => {
				if (!isCurrent) {
					return;
				}
				entries = page.entries;
				nextCursor = page.nextCursor;
			})
			.catch((error: Error) => isCurrent && (errorMessage = error.message))
			.finally(() => isCurrent && (isLoading = false));
		return () => (isCurrent = false);
	});

	async function loadMore() {
		if (!nextCursor || isLoadingMore) {
			return;
		}
		isLoadingMore = true;
		try {
			const page = await attendanceStore.loadAuditLogs({ category, classroomId, before: nextCursor });
			entries = [...entries, ...page.entries];
			nextCursor = page.nextCursor;
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isLoadingMore = false;
		}
	}

	const formatTime = (iso: string) =>
		new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });

	type StudentChange = { studentId: string; name: string; from: Status | null; to: Status };
	type StudentStatus = { studentId: string; name: string; status: Status };
	/** Per-student lines for attendance entries (who changed, or who was not present on the first save). */
	function getStudentLines(entry: AuditLogEntry): { name: string; from: Status | null; to: Status }[] {
		const details = entry.details as { changes?: StudentChange[]; notPresent?: StudentStatus[] } | null;
		if (entry.action === 'attendance.update') {
			return details?.changes ?? [];
		}
		if (entry.action === 'attendance.create') {
			return (details?.notPresent ?? []).map((student) => ({ name: student.name, from: null, to: student.status }));
		}
		return [];
	}
	/** Other entries keep their field-by-field changes as plain sentences. */
	const getChangeLines = (entry: AuditLogEntry) =>
		entry.action.startsWith('attendance.') ? [] : ((entry.details as { changes?: unknown } | null)?.changes as string[] | undefined) ?? [];
</script>

<svelte:head><title>ประวัติการแก้ไข · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

<PageHeader title="ประวัติการแก้ไข" subtitle="ใครแก้อะไร เมื่อไร — การเช็คชื่อ (รายคนว่าเปลี่ยนจากอะไรเป็นอะไร) ข้อมูลนักเรียน ห้อง ครู และการตั้งค่าอื่นๆ" />

<div class="mb-5 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
	<div>
		<Label  for="log-category">ประเภท</Label>
		<Select.Root type="single" value={category || 'all'} onValueChange={(next) => (category = next === 'all' ? '' : next)}>
			<Select.Trigger id="log-category">{CATEGORIES.find((option) => option.value === category)?.label}</Select.Trigger>
			<Select.Content>
				{#each CATEGORIES as option (option.value)}<Select.Item value={option.value || 'all'} label={option.label} />{/each}
			</Select.Content>
		</Select.Root>
	</div>
	<div>
		<Label  for="log-classroom">ห้องเรียน</Label>
		<Select.Root type="single" value={classroomId || 'all'} onValueChange={(next) => (classroomId = next === 'all' ? '' : next)}>
			<Select.Trigger id="log-classroom">{sortedClassrooms.find((classroom) => classroom.id === classroomId)?.name ?? 'ทุกห้อง'}</Select.Trigger>
			<Select.Content>
				<Select.Item value="all" label="ทุกห้อง" />
				{#each sortedClassrooms as classroom (classroom.id)}<Select.Item value={classroom.id} label={classroom.name} />{/each}
			</Select.Content>
		</Select.Root>
	</div>
</div>

<div class="card overflow-hidden">
	{#if isLoading}
		<div class="flex items-center justify-center gap-2 px-4 py-14 text-ink-faint"><LoaderCircle size={18} class="animate-spin" />กำลังโหลด…</div>
	{:else if errorMessage}
		<Alert class="m-4">{errorMessage}</Alert>
	{:else}
		<ul>
			{#each entries as entry (entry.id)}
				{@const studentLines = getStudentLines(entry)}
				{@const changeLines = getChangeLines(entry)}
				<li class="border-t border-line px-4 py-3.5 first:border-t-0">
					<div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
						<time class="mono shrink-0 text-ink-faint" datetime={entry.createdAt}>{formatTime(entry.createdAt)}</time>
						<span class="text-small font-medium text-ink">
							{entry.actorRole === 'TEACHER' ? `ครู ${entry.actorName}` : entry.actorName}
						</span>
						{#if entry.actorRole === 'ADMIN'}<Badge><ShieldCheck size={13} class="shrink-0 text-mark-700" />ผู้ดูแล</Badge>{/if}
						{#if entry.actorRole === 'STUDENT'}<Badge>นักเรียน</Badge>{/if}
					</div>
					<p class="mt-1 text-body break-words text-ink-soft">{entry.summary}</p>

					{#if studentLines.length || changeLines.length}
						<Collapsible.Root class="group mt-2">
							<Collapsible.Trigger class="inline-flex min-h-10 cursor-pointer items-center gap-1 text-small font-medium text-ink-soft hover:text-ink">
								<ChevronDown size={15} class="transition-transform group-data-[state=open]:rotate-180" />
								{#if entry.action === 'attendance.create'}นักเรียนที่ไม่ได้ "มา" ({studentLines.length} คน)
								{:else if studentLines.length}ดูรายคน ({studentLines.length} คน)
								{:else}ดูรายละเอียด{/if}
							</Collapsible.Trigger>
							<Collapsible.Content>
								<ul class="mt-2 space-y-1 rounded-lg bg-page/70 px-3 py-2 text-small">
									{#each studentLines as line}
										<li class="flex flex-wrap items-center gap-x-2">
											<span class="text-ink">{line.name}</span>
											{#if line.from}
												<span class="inline-flex items-center gap-1 text-ink-faint"
													><span class="size-2 rounded-full {STATUS[line.from].dotClass}"></span>{STATUS[line.from].label}</span
												>
												<span class="text-ink-faint" aria-label="เปลี่ยนเป็น">→</span>
											{/if}
											<span class="inline-flex items-center gap-1 font-medium text-ink"
												><span class="size-2 rounded-full {STATUS[line.to].dotClass}"></span>{STATUS[line.to].label}</span
											>
										</li>
									{/each}
									{#each changeLines as line}<li class="text-ink-soft">{line}</li>{/each}
								</ul>
							</Collapsible.Content>
						</Collapsible.Root>
					{/if}
				</li>
			{:else}
				<li class="px-4 py-14 text-center">
					<History size={28} class="mx-auto mb-2 text-ink-faint" />
					<p class="text-lead text-ink-soft">ยังไม่มีประวัติ{category || classroomId ? 'ตามที่เลือก' : ''}</p>
				</li>
			{/each}
		</ul>
	{/if}
</div>

{#if nextCursor && !isLoading}
	<div class="mt-4 flex justify-center">
		<Button variant="outline" onclick={loadMore} disabled={isLoadingMore}>
			{#if isLoadingMore}<LoaderCircle size={15} class="animate-spin" />{/if}โหลดเพิ่ม
		</Button>
	</div>
{/if}
