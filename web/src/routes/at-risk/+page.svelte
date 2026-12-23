<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Alert } from '#lib/components/ui/alert/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import { featureAudience } from '#lib/utils/departments.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import AiAnswer from '#lib/components/ai/AiAnswer.svelte';
	import { aiStore } from '#lib/stores/ai.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import type { AtRiskReport } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import { AlertTriangle, BookOpen, CheckCircle2, ChevronDown, ChevronRight, CircleAlert, RefreshCw, Search, SlidersHorizontal, Sparkles, Users } from '@lucide/svelte';

	const myHomeroomIds = $derived.by(() => {
		if (authStore.role !== 'teacher' || !authStore.currentTeacherId) {
			return [] as string[];
		}
		return classroomStore.classrooms
			.filter((classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId))
			.map((classroom) => classroom.id);
	});
	// ฝ่ายวิชาการ / ทั่วไป (and the admin) see the whole school; other homeroom teachers only their own rooms
	const isSchoolWide = $derived(authStore.canUse('atRiskSchoolWide'));
	const isStaff = $derived(isSchoolWide || (authStore.role === 'teacher' && myHomeroomIds.length > 0));

	let selectedTermId = $state<string>('active');
	let customFrom = $state('');
	let customTo = $state(TODAY_KEY);
	let selectedGrade = $state<string>('all');
	let selectedClassroomId = $state<string>('all');
	let onlyMyRooms = $state(false);
	let levelFilter = $state<'all' | 'risk' | 'warning'>('all');
	let minSessions = $state<string>('1');
	let searchQuery = $state('');
	let areFiltersOpen = $state(false);
	const changedFilterCount = $derived(
		[selectedTermId !== 'active', selectedGrade !== 'all', selectedClassroomId !== 'all', minSessions !== '1'].filter(Boolean).length
	);

	let report = $state<AtRiskReport | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');
	let initializedDefaults = false;

	function defaultStartDate() {
		const date = fromDateKey(TODAY_KEY);
		date.setDate(date.getDate() - 89);
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const day = String(date.getDate()).padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	// Default teacher with homerooms to their own rooms on first load
	$effect(() => {
		if (!initializedDefaults && isStaff) {
			initializedDefaults = true;
			customFrom = academicStore.activeTerm?.startDate ?? defaultStartDate();
			customTo = academicStore.activeTerm?.endDate ?? TODAY_KEY;
			if (authStore.role === 'teacher' && myHomeroomIds.length > 0) {
				onlyMyRooms = true;
			}
		}
	});

	const effectiveRange = $derived.by(() => {
		if (selectedTermId === 'active') {
			const term = academicStore.activeTerm;
			if (term) {
				return { from: term.startDate, to: term.endDate };
			}
			return null;
		}
		if (selectedTermId === 'custom') {
			if (customFrom && customTo && customFrom <= customTo) {
				return { from: customFrom, to: customTo };
			}
			return null;
		}
		const chosen = academicStore.terms.find((term) => term.id === selectedTermId);
		if (chosen) {
			return { from: chosen.startDate, to: chosen.endDate };
		}
		return null;
	});

	const availableClassrooms = $derived.by(() => {
		let rooms = classroomStore.classrooms;
		if (onlyMyRooms && myHomeroomIds.length > 0) {
			const mySet = new Set(myHomeroomIds);
			rooms = rooms.filter((room) => mySet.has(room.id));
		}
		if (selectedGrade !== 'all') {
			const gradeNumber = Number(selectedGrade);
			rooms = rooms.filter((room) => room.grade === gradeNumber);
		}
		return rooms;
	});

	let loadGeneration = 0;

	async function loadReport() {
		if (!isStaff) {
			return;
		}
		const generation = ++loadGeneration;
		isLoading = true;
		errorMessage = '';
		try {
			const params = new URLSearchParams();
			if (effectiveRange) {
				params.set('from', effectiveRange.from);
				params.set('to', effectiveRange.to);
			}
			if (selectedGrade !== 'all') {
				params.set('grade', selectedGrade);
			}
			if (selectedClassroomId !== 'all') {
				params.set('classroomId', selectedClassroomId);
			}
			params.set('minSessions', minSessions);
			const data = await apiClient.request<AtRiskReport>(`/reports/at-risk?${params.toString()}`);
			if (generation !== loadGeneration) {
				return;
			}
			report = data;
		} catch (error) {
			if (generation !== loadGeneration) {
				return;
			}
			errorMessage = error instanceof Error ? error.message : 'โหลดรายงานกลุ่มเสี่ยงไม่สำเร็จ';
		} finally {
			if (generation === loadGeneration) {
				isLoading = false;
			}
		}
	}

	$effect(() => {
		if (!isStaff) {
			return;
		}
		// Track reactive filter inputs
		void selectedTermId;
		void customFrom;
		void customTo;
		void selectedGrade;
		void selectedClassroomId;
		void minSessions;
		void academicStore.terms.length;
		void loadReport();
	});

	const filteredStudents = $derived.by(() => {
		if (!report) {
			return [];
		}
		const query = searchQuery.trim().toLowerCase();
		const mySet = new Set(myHomeroomIds);
		return report.students.filter((entry) => {
			if (onlyMyRooms && myHomeroomIds.length > 0 && !mySet.has(entry.student.classroom.id)) {
				return false;
			}
			if (levelFilter !== 'all' && entry.level !== levelFilter) {
				return false;
			}
			if (query) {
				const fullName = `${entry.student.prefix}${entry.student.firstName} ${entry.student.lastName}`.toLowerCase();
				const matchesName = fullName.includes(query);
				const matchesCode = entry.student.code.toLowerCase().includes(query);
				const matchesRoom = entry.student.classroom.name.toLowerCase().includes(query);
				const matchesSubject = entry.subjects.some(
					(subject) =>
						subject.subjectCode.toLowerCase().includes(query) ||
						(subject.subjectName?.toLowerCase().includes(query) ?? false)
				);
				if (!matchesName && !matchesCode && !matchesRoom && !matchesSubject) {
					return false;
				}
			}
			return true;
		});
	});

	const visibleRiskCount = $derived(filteredStudents.filter((entry) => entry.level === 'risk').length);
	const visibleWarningCount = $derived(filteredStudents.filter((entry) => entry.level === 'warning').length);
	const visibleSubjectRiskCount = $derived(
		filteredStudents.reduce((sum, entry) => sum + entry.subjects.filter((subject) => subject.level === 'risk').length, 0)
	);

	function handleTermChange(nextTermId: string) {
		selectedTermId = nextTermId;
		if (nextTermId === 'custom' && !customFrom) {
			customFrom = report?.from ?? defaultStartDate();
			customTo = report?.to ?? TODAY_KEY;
		}
	}

	function handleGradeChange(nextGrade: string) {
		selectedGrade = nextGrade;
		if (selectedClassroomId !== 'all') {
			const room = classroomStore.getById(selectedClassroomId);
			if (room && nextGrade !== 'all' && String(room.grade) !== nextGrade) {
				selectedClassroomId = 'all';
			}
		}
	}

	const termLabel = $derived.by(() => {
		if (selectedTermId === 'active') {
			return academicStore.activeTerm ? `${academicStore.activeTerm.name} (ปัจจุบัน)` : '90 วันล่าสุด';
		}
		if (selectedTermId === 'custom') {
			return 'กำหนดช่วงวันที่เอง';
		}
		return academicStore.terms.find((term) => term.id === selectedTermId)?.name ?? 'เลือกภาคเรียน';
	});
	/** "ภาคเรียนที่ 2/2569 · ม.1 · ม.1/2" — what the folded filters are set to. */
	const filterSummary = $derived(
		[
			termLabel,
			selectedGrade !== 'all' ? `ม.${selectedGrade}` : '',
			selectedClassroomId !== 'all' ? (classroomStore.getById(selectedClassroomId)?.name ?? '') : '',
			minSessions !== '1' ? `≥ ${minSessions} คาบ` : ''
		]
			.filter(Boolean)
			.join(' · ')
	);
	// AI support plan: the server sends only counts and the grade to the AI, never the student's name.
	let isPlanOpen = $state(false);
	let planStudentName = $state('');
	let planText = $state('');
	let isPlanLoading = $state(false);
	async function openSupportPlan(studentId: string, studentName: string) {
		planStudentName = studentName;
		planText = '';
		isPlanOpen = true;
		isPlanLoading = true;
		try {
			planText = await aiStore.text('/ai/support-plan', { studentId });
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
			isPlanOpen = false;
		} finally {
			isPlanLoading = false;
		}
	}
	$effect(() => {
		aiStore.load();
	});
</script>

<svelte:head><title>นักเรียนเสี่ยง มส. · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !isStaff}
	<Forbidden requiredRole="ครูที่ปรึกษา, {featureAudience('atRiskSchoolWide')} หรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title="นักเรียนกลุ่มเสี่ยงขาดเรียน (มส.)"
		subtitle="ติดตามเวลาเรียนรายวิชาและแจ้งเตือนนักเรียนที่มีเวลาเรียนต่ำกว่าเกณฑ์ (< 85% เฝ้าระวัง · < 80% เสี่ยง มส.)"
	>
		{#snippet actions()}
			<Button variant="outline" onclick={() => loadReport()} disabled={isLoading}>
				<RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช
			</Button>
		{/snippet}
	</PageHeader>

	<!-- Counts first, so a phone shows them before the filters -->
	{#if report}
		<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
			<div class="card border-absent-200 bg-absent-50/40 p-4 sm:p-5">
				<div class="flex items-center gap-2 text-small font-semibold text-absent-ink">
					<CircleAlert size={16} />เสี่ยง มส. (&lt; {report.riskThreshold}%)
				</div>
				<p class="figure mt-2 text-display text-absent-ink">{visibleRiskCount} <span class="text-body font-normal">คน</span></p>
				<p class="mt-1 text-caption text-ink-faint">รวม {visibleSubjectRiskCount} รายวิชาที่เวลาเรียนต่ำกว่าเกณฑ์</p>
			</div>

			<div class="card p-4 sm:p-5">
				<div class="flex items-center gap-2 text-small font-semibold text-late">
					<AlertTriangle size={16} />เฝ้าระวัง (&lt; {report.warnThreshold}%)
				</div>
				<p class="figure mt-2 text-display text-ink">{visibleWarningCount} <span class="text-body font-normal text-ink-faint">คน</span></p>
				<p class="mt-1 text-caption text-ink-faint">ควรแจ้งเตือนนักเรียนและผู้ปกครองล่วงหน้า</p>
			</div>

			<!-- on a phone the ตัวกรอง button already names the term -->
			<div class="card p-4 max-sm:hidden sm:p-5">
				<div class="flex items-center gap-2 text-small font-semibold text-ink-soft">
					<BookOpen size={16} />ช่วงเวลาที่ประเมิน
				</div>
				<p class="mt-2 text-lead font-semibold text-ink">
					{report.termName ?? 'ช่วงวันที่ที่เลือก'}
				</p>
				<p class="mt-1 text-caption text-ink-faint">
					{formatThaiDate(fromDateKey(report.from))} – {formatThaiDate(fromDateKey(report.to))} · ตรวจสอบ {report.summary.totalStudentsChecked} คน
				</p>
			</div>
		</div>
	{/if}

	<!-- Filters: on a phone the four dropdowns fold behind one ตัวกรอง button -->
	<section class="card mb-6 space-y-4 p-4 sm:p-5">
		<button
			type="button"
			class="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg text-left text-body font-medium text-ink sm:hidden"
			aria-expanded={areFiltersOpen}
			aria-controls="at-risk-filters"
			onclick={() => (areFiltersOpen = !areFiltersOpen)}
		>
			<span class="flex items-center gap-2"><SlidersHorizontal size={17} />ตัวกรอง{#if changedFilterCount}<Badge variant="count" class="count-active">{changedFilterCount}</Badge>{/if}</span>
			<span class="min-w-0 truncate text-small font-normal text-ink-faint">{filterSummary}</span>
			<ChevronDown size={17} class="shrink-0 transition-transform {areFiltersOpen ? 'rotate-180' : ''}" />
		</button>
		<div id="at-risk-filters" class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 {areFiltersOpen ? '' : 'max-sm:hidden'}">
			<div>
				<p class="field-label mb-1.5">ช่วงเวลา / ภาคเรียน</p>
				<Select.Root type="single" value={selectedTermId} onValueChange={handleTermChange}>
					<Select.Trigger class="w-full">{termLabel}</Select.Trigger>
					<Select.Content>
						<Select.Item value="active" label={academicStore.activeTerm ? `${academicStore.activeTerm.name} (ปัจจุบัน)` : '90 วันล่าสุด'} />
						{#each academicStore.terms as term (term.id)}
							<Select.Item value={term.id} label={term.isActive ? `${term.name} (กำลังใช้งาน)` : term.name} />
						{/each}
						<Select.Item value="custom" label="กำหนดช่วงวันที่เอง" />
					</Select.Content>
				</Select.Root>
			</div>

			<div>
				<p class="field-label mb-1.5">ระดับชั้น</p>
				<Select.Root type="single" value={selectedGrade} onValueChange={handleGradeChange}>
					<Select.Trigger class="w-full">{selectedGrade === 'all' ? 'ทุกระดับชั้น' : `ม.${selectedGrade}`}</Select.Trigger>
					<Select.Content>
						<Select.Item value="all" label="ทุกระดับชั้น" />
						{#each [1, 2, 3, 4, 5, 6] as grade}
							<Select.Item value={String(grade)} label={`ม.${grade}`} />
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<div>
				<p class="field-label mb-1.5">ห้องเรียน</p>
				<Select.Root type="single" value={selectedClassroomId} onValueChange={(value) => (selectedClassroomId = value)}>
					<Select.Trigger class="w-full">
						{selectedClassroomId === 'all' ? 'ทุกห้องเรียน' : (classroomStore.getById(selectedClassroomId)?.name ?? 'ทุกห้องเรียน')}
					</Select.Trigger>
					<Select.Content>
						<Select.Item value="all" label="ทุกห้องเรียน" />
						{#each availableClassrooms as room (room.id)}
							<Select.Item value={room.id} label={room.name} />
						{/each}
					</Select.Content>
				</Select.Root>
			</div>

			<div>
				<p class="field-label mb-1.5">คาบขั้นต่ำต่อวิชา</p>
				<Select.Root type="single" value={minSessions} onValueChange={(value) => (minSessions = value)}>
					<Select.Trigger class="w-full">อย่างน้อย {minSessions} คาบ</Select.Trigger>
					<Select.Content>
						<Select.Item value="1" label="อย่างน้อย 1 คาบ" />
						<Select.Item value="3" label="อย่างน้อย 3 คาบ" />
						<Select.Item value="5" label="อย่างน้อย 5 คาบ" />
						<Select.Item value="10" label="อย่างน้อย 10 คาบ" />
					</Select.Content>
				</Select.Root>
			</div>
		</div>

		{#if selectedTermId === 'custom'}
			<div class="flex flex-wrap items-end gap-3 border-t border-line pt-3 {areFiltersOpen ? '' : 'max-sm:hidden'}">
				<div>
					<p class="field-label mb-1">ตั้งแต่วันที่</p>
					<DatePicker bind:value={customFrom} max={customTo || TODAY_KEY} label="วันที่เริ่มต้น" align="left" />
				</div>
				<div>
					<p class="field-label mb-1">ถึงวันที่</p>
					<DatePicker bind:value={customTo} min={customFrom || '2020-01-01'} max="2035-12-31" label="วันที่สิ้นสุด" align="left" />
				</div>
			</div>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="rounded-full border px-3 py-1.5 text-small font-medium transition-colors {levelFilter === 'all'
						? 'border-ink bg-ink text-white'
						: 'border-line bg-white text-ink-soft hover:bg-page'}"
					onclick={() => (levelFilter = 'all')}
				>
					ทั้งหมด ({visibleRiskCount + visibleWarningCount})
				</button>
				<button
					type="button"
					class="rounded-full border px-3 py-1.5 text-small font-medium transition-colors {levelFilter === 'risk'
						? 'border-absent-ink bg-absent-ink text-white'
						: 'border-absent-200 bg-absent-50/70 text-absent-ink hover:bg-absent-50'}"
					onclick={() => (levelFilter = 'risk')}
				>
					เสี่ยง มส. &lt; {report?.riskThreshold ?? 80}% ({visibleRiskCount})
				</button>
				<button
					type="button"
					class="rounded-full border px-3 py-1.5 text-small font-medium transition-colors {levelFilter === 'warning'
						? 'border-late bg-late text-white'
						: 'border-line bg-white text-ink-soft hover:bg-page'}"
					onclick={() => (levelFilter = 'warning')}
				>
					เฝ้าระวัง &lt; {report?.warnThreshold ?? 85}% ({visibleWarningCount})
				</button>

				{#if myHomeroomIds.length > 0 && isSchoolWide}
					<button
						type="button"
						class="ml-1 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-small font-medium transition-colors {onlyMyRooms
							? 'border-brand-600 bg-brand-50 text-brand-700'
							: 'border-line bg-white text-ink-soft hover:bg-page'}"
						onclick={() => {
							onlyMyRooms = !onlyMyRooms;
							if (onlyMyRooms && selectedClassroomId !== 'all' && !myHomeroomIds.includes(selectedClassroomId)) {
								selectedClassroomId = 'all';
							}
						}}
					>
						<Users size={14} />เฉพาะห้องที่ปรึกษาของฉัน
					</button>
				{/if}
			</div>

			<div class="relative w-full sm:w-64">
				<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
				<Input class="pl-9" placeholder="ค้นหาชื่อ รหัส หรือวิชา..." bind:value={searchQuery} />
			</div>
		</div>
	</section>

	{#if errorMessage}
		<Alert class="mb-6">{errorMessage}</Alert>
	{/if}

	{#if isLoading && !report}
		<PageSkeleton variant="table" />
	{:else if report}
		<!-- Student list -->
		{#if filteredStudents.length === 0}
			<section class="card flex flex-col items-center justify-center px-6 py-14 text-center">
				<CheckCircle2 size={36} class="text-present" />
				<h2 class="mt-3 text-title font-semibold text-ink">ไม่พบนักเรียนกลุ่มเสี่ยงตามเงื่อนไขที่เลือก</h2>
				<p class="mt-1 max-w-md text-body text-ink-faint">
					นักเรียนทุกคนในช่วงเวลาที่เลือกมีเวลาเรียนรายวิชาตั้งแต่ {report.warnThreshold}% ขึ้นไป (ไม่นับคาบโฮมรูม)
				</p>
			</section>
		{:else}
			<section class="card overflow-hidden">
				<div class="border-b border-line px-5 py-3.5">
					<h2 class="text-title font-semibold">รายชื่อนักเรียนกลุ่มเสี่ยง ({filteredStudents.length} คน)</h2>
					<p class="mt-0.5 text-caption text-ink-faint">เรียงตามระดับความเสี่ยงและอัตราการมาเรียนต่ำสุดก่อน · กดที่ชื่อเพื่อเปิดรายงานรายบุคคล</p>
				</div>
				<ul class="divide-y divide-line">
					{#each filteredStudents as entry (entry.student.id)}
						<li class="p-4 sm:px-5 sm:py-4">
							<div class="flex flex-wrap items-start justify-between gap-3">
								<a href="/report/student/{entry.student.id}" class="group flex min-w-0 items-center gap-3">
									<UserAvatar
										src={avatarStore.getUrl('STUDENT', entry.student.id, entry.student.hasAvatar)}
										name={`${entry.student.firstName} ${entry.student.lastName}`}
										size="md"
									/>
									<div class="min-w-0">
										<div class="flex flex-wrap items-center gap-2">
											<span class="truncate text-lead font-semibold text-ink group-hover:text-brand-700 group-hover:underline">
												{entry.student.prefix}{entry.student.firstName} {entry.student.lastName}
											</span>
											<Badge>{entry.student.classroom.name}</Badge>
											{#if entry.level === 'risk'}
												<Badge variant="destructive"><CircleAlert size={13} class="shrink-0 text-absent" />เสี่ยง มส.</Badge>
											{:else}
												<Badge><AlertTriangle size={13} class="shrink-0 text-late" />เฝ้าระวัง</Badge>
											{/if}
										</div>
										<p class="mt-0.5 text-small text-ink-faint">
											รหัส <span class="mono">{entry.student.code}</span> · เลขที่ {entry.student.number}
											· รวมทุกวิชา มาเรียน <span class="font-semibold text-ink tabular-nums">{entry.overallRate}%</span>
											({entry.attendedSessions}/{entry.totalSessions} คาบ · ขาด {entry.absentCount} · ลา {entry.leaveCount} · สาย {entry.lateCount})
										</p>
									</div>
								</a>

								<div class="flex flex-wrap gap-2">
									{#if aiStore.enabled}
										<Button
											variant="outline"
											onclick={() => openSupportPlan(entry.student.id, `${entry.student.prefix}${entry.student.firstName} ${entry.student.lastName}`)}
										>
											<Sparkles size={15} />แผนช่วยเหลือ AI
										</Button>
									{/if}
									<Button variant="outline" href="/report/student/{entry.student.id}">
										ดูรายงาน<ChevronRight size={15} />
									</Button>
								</div>
							</div>

							{#if entry.subjects.length > 0}
								<div class="mt-3 flex flex-wrap gap-2 pl-0 sm:pl-12">
									{#each entry.subjects as subject (subject.subjectCode)}
										<div
											class="inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-small {subject.level === 'risk'
												? 'border-absent-200 bg-absent-50/70 text-absent-ink'
												: 'border-line bg-page text-ink'}"
										>
											<span class="mono font-semibold">{subject.subjectCode}</span>
											{#if subject.subjectName}
												<span class="text-ink-soft">{subject.subjectName}</span>
											{/if}
											<span class="font-semibold tabular-nums">· {subject.rate}%</span>
											<span class="text-caption text-ink-faint tabular-nums">
												({subject.attended}/{subject.total} คาบ · ขาด {subject.absent} · ลา {subject.leave})
											</span>
										</div>
									{/each}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
{/if}

<Modal bind:open={isPlanOpen} title="ร่างแผนช่วยเหลือ: {planStudentName}" size="lg">
	<p class="text-small text-ink-faint">AI เห็นเฉพาะตัวเลขการมาเรียน การมาสาย พฤติกรรม และการลา 90 วันล่าสุด ไม่เห็นชื่อนักเรียน</p>
	<AiAnswer text={planText} loading={isPlanLoading} label="แผนช่วยเหลือ" />
</Modal>
