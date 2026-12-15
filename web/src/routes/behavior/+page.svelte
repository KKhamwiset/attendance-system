<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import PageSkeleton from '#lib/components/ui/PageSkeleton.svelte';
	import ProtectedImageModal from '#lib/components/ui/ProtectedImageModal.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import type { BehaviorRecord, BehaviorResponse } from '#lib/types.js';
	import { academicStore } from '#lib/stores/academic.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { behaviorStore } from '#lib/stores/behavior.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import {
		Award,
		Image as ImageIcon,
		LoaderCircle,
		Minus,
		Plus,
		RefreshCw,
		Search,
		Trash2,
		TrendingDown,
		TrendingUp,
		Upload,
		Users,
		X
	} from '@lucide/svelte';

	const CATEGORIES = ['ความประพฤติ', 'การแต่งกาย', 'จิตอาสา', 'การเรียน', 'ระเบียบวินัย', 'อื่นๆ'];

	const PRESETS: { direction: 'add' | 'deduct'; points: number; category: string; reason: string }[] = [
		{ direction: 'add', points: 5, category: 'จิตอาสา', reason: 'ช่วยเหลืองานครู / จิตอาสา' },
		{ direction: 'add', points: 10, category: 'ความประพฤติ', reason: 'ทำความดี / เก็บของมีค่าคืนเจ้าของ' },
		{ direction: 'add', points: 5, category: 'การแต่งกาย', reason: 'แต่งกายถูกระเบียบดีเด่น' },
		{ direction: 'deduct', points: 5, category: 'การแต่งกาย', reason: 'ผิดระเบียบเครื่องแต่งกาย / ทรงผม' },
		{ direction: 'deduct', points: 5, category: 'ระเบียบวินัย', reason: 'มาสาย / ไม่เข้าเรียนตามเวลา' },
		{ direction: 'deduct', points: 10, category: 'ความประพฤติ', reason: 'รบกวนการเรียนการสอน / ไม่เชื่อฟังครู' },
		{ direction: 'deduct', points: 20, category: 'ความประพฤติ', reason: 'ทะเลาะวิวาท / พฤติกรรมรุนแรง' }
	];

	const isSignedIn = $derived(authStore.role !== 'guest' && Boolean(authStore.user));
	const isStudent = $derived(authStore.role === 'student');
	const isStaff = $derived(authStore.role === 'teacher' || authStore.role === 'admin');

	const myHomeroomIds = $derived.by(() => {
		if (authStore.role !== 'teacher' || !authStore.currentTeacherId) {
			return [] as string[];
		}
		return classroomStore.classrooms
			.filter((classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId))
			.map((classroom) => classroom.id);
	});

	function canDeleteRecord(record: BehaviorRecord) {
		if (authStore.role === 'admin') {
			return true;
		}
		if (authStore.role !== 'teacher') {
			return false;
		}
		return record.recordedById === authStore.user?.id || myHomeroomIds.includes(record.classroomId);
	}

	let data = $state<BehaviorResponse | null>(null);
	let isLoading = $state(false);
	let errorMessage = $state('');

	// Filters
	let selectedTermId = $state<string>('active');
	let selectedRoomId = $state<string>('all');
	let onlyMyRooms = $state(false);
	let activeTab = $state<'summaries' | 'records'>('summaries');
	let searchQuery = $state('');
	let defaultsInitialized = false;

	$effect(() => {
		if (!defaultsInitialized && isSignedIn) {
			defaultsInitialized = true;
			if (authStore.role === 'teacher' && myHomeroomIds.length > 0) {
				onlyMyRooms = true;
			}
		}
	});

	const selectedRange = $derived.by(() => {
		if (selectedTermId === 'active') {
			return null;
		}
		if (selectedTermId === 'all') {
			return { from: '2020-01-01', to: '2035-12-31' };
		}
		const chosen = academicStore.terms.find((term) => term.id === selectedTermId);
		if (chosen) {
			return { from: chosen.startDate, to: chosen.endDate };
		}
		return null;
	});

	let loadGeneration = 0;

	async function loadBehavior() {
		if (!isSignedIn) {
			return;
		}
		const generation = ++loadGeneration;
		isLoading = true;
		errorMessage = '';
		try {
			const result = await behaviorStore.list({
				classroomId: isStaff && selectedRoomId !== 'all' ? selectedRoomId : undefined,
				from: selectedRange?.from,
				to: selectedRange?.to
			});
			if (generation !== loadGeneration) {
				return;
			}
			data = result;
		} catch (error) {
			if (generation !== loadGeneration) {
				return;
			}
			errorMessage = error instanceof Error ? error.message : 'โหลดข้อมูลคะแนนความประพฤติไม่สำเร็จ';
		} finally {
			if (generation === loadGeneration) {
				isLoading = false;
			}
		}
	}

	$effect(() => {
		if (!isSignedIn) {
			return;
		}
		void selectedTermId;
		void selectedRoomId;
		void academicStore.terms.length;
		void loadBehavior();
	});

	const visibleSummaries = $derived.by(() => {
		if (!data) {
			return [];
		}
		const mySet = new Set(myHomeroomIds);
		const query = searchQuery.trim().toLowerCase();
		return data.summaries.filter((item) => {
			if (isStaff && onlyMyRooms && myHomeroomIds.length > 0 && !mySet.has(item.classroom.id)) {
				return false;
			}
			if (query) {
				const fullName = `${item.student.prefix}${item.student.firstName} ${item.student.lastName}`.toLowerCase();
				if (
					!fullName.includes(query) &&
					!item.student.code.toLowerCase().includes(query) &&
					!item.classroom.name.toLowerCase().includes(query)
				) {
					return false;
				}
			}
			return true;
		});
	});

	const visibleRecords = $derived.by(() => {
		if (!data) {
			return [];
		}
		const mySet = new Set(myHomeroomIds);
		const query = searchQuery.trim().toLowerCase();
		return data.records.filter((record) => {
			if (isStaff && onlyMyRooms && myHomeroomIds.length > 0 && !mySet.has(record.classroomId)) {
				return false;
			}
			if (query) {
				const fullName = `${record.student.prefix}${record.student.firstName} ${record.student.lastName}`.toLowerCase();
				if (
					!fullName.includes(query) &&
					!record.student.code.toLowerCase().includes(query) &&
					!record.classroom.name.toLowerCase().includes(query) &&
					!record.category.toLowerCase().includes(query) &&
					!record.reason.toLowerCase().includes(query)
				) {
					return false;
				}
			}
			return true;
		});
	});

	const deductedStudentCount = $derived(visibleSummaries.filter((item) => item.currentScore < 100).length);
	const totalAddRecords = $derived(visibleRecords.filter((record) => record.points > 0).length);
	const totalDeductRecords = $derived(visibleRecords.filter((record) => record.points < 0).length);
	const ownSummary = $derived(isStudent ? (data?.summaries[0] ?? null) : null);

	// ----- Create behavior record modal -----
	let isCreateModalOpen = $state(false);
	let formRoomId = $state('');
	let formStudentId = $state('');
	let formDirection = $state<'deduct' | 'add'>('deduct');
	let formPoints = $state<number>(5);
	let formDate = $state(TODAY_KEY);
	let formCategory = $state('ความประพฤติ');
	let formReason = $state('');
	let formNotifyLine = $state(false);
	let formFile = $state<File | null>(null);
	let formFileInput = $state<HTMLInputElement>();
	let isSubmitting = $state(false);

	const formRoomStudents = $derived(formRoomId ? studentStore.getByClassroom(formRoomId) : []);

	function openCreateModal(prefill?: { classroomId: string; studentId: string }) {
		const defaultRoom =
			prefill?.classroomId ||
			(selectedRoomId !== 'all' ? selectedRoomId : '') ||
			myHomeroomIds[0] ||
			classroomStore.classrooms[0]?.id ||
			'';
		formRoomId = defaultRoom;
		formStudentId = prefill?.studentId || (defaultRoom ? (studentStore.getByClassroom(defaultRoom)[0]?.id ?? '') : '');
		formDirection = 'deduct';
		formPoints = 5;
		formDate = TODAY_KEY;
		formCategory = 'ความประพฤติ';
		formReason = '';
		formNotifyLine = false;
		formFile = null;
		if (formFileInput) {
			formFileInput.value = '';
		}
		isCreateModalOpen = true;
	}

	function handleFormRoomChange(nextRoomId: string) {
		formRoomId = nextRoomId;
		formStudentId = studentStore.getByClassroom(nextRoomId)[0]?.id ?? '';
	}

	function applyPreset(preset: (typeof PRESETS)[number]) {
		formDirection = preset.direction;
		formPoints = preset.points;
		formCategory = preset.category;
		formReason = preset.reason;
	}

	function handleFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		formFile = input.files?.[0] ?? null;
	}

	async function submitRecord(event: SubmitEvent) {
		event.preventDefault();
		if (isSubmitting) {
			return;
		}
		const magnitude = Math.abs(Math.trunc(Number(formPoints)));
		if (!formStudentId) {
			toastStore.show('กรุณาเลือกนักเรียน', 'error');
			return;
		}
		if (!magnitude || magnitude < 1 || magnitude > 100) {
			toastStore.show('คะแนนต้องอยู่ระหว่าง 1–100', 'error');
			return;
		}
		if (!formReason.trim()) {
			toastStore.show('กรุณาระบุรายละเอียด/เหตุผล', 'error');
			return;
		}

		const signedPoints = formDirection === 'add' ? magnitude : -magnitude;
		isSubmitting = true;
		try {
			const ok = await toastStore.runAction(
				async () => {
					const created = await behaviorStore.create({
						studentId: formStudentId,
						date: formDate,
						points: signedPoints,
						category: formCategory,
						reason: formReason.trim(),
						notifyLine: formNotifyLine
					});
					if (formFile) {
						await behaviorStore.uploadPhoto(created.id, formFile);
					}
					await loadBehavior();
				},
				signedPoints > 0 ? `เพิ่มคะแนน +${magnitude} แล้ว` : `ตัดคะแนน -${magnitude} แล้ว`,
				formFile ? 'กำลังบันทึกคะแนนและอัปโหลดรูปหลักฐาน...' : 'กำลังบันทึกคะแนนความประพฤติ...'
			);
			if (ok) {
				isCreateModalOpen = false;
			}
		} finally {
			isSubmitting = false;
		}
	}

	async function deleteRecord(record: BehaviorRecord) {
		const pointsLabel = record.points > 0 ? `+${record.points}` : `${record.points}`;
		if (!confirm(`ต้องการลบบันทึกคะแนน (${pointsLabel}) ของ ${record.student.prefix}${record.student.firstName} ${record.student.lastName} ใช่หรือไม่?`)) {
			return;
		}
		await toastStore.runAction(async () => {
			await behaviorStore.remove(record.id);
			await loadBehavior();
		}, 'ลบบันทึกคะแนนความประพฤติแล้ว');
	}

	// ----- Evidence photo modal -----
	let viewingPhoto = $state<{ id: string; title: string; subtitle: string } | null>(null);
	let isPhotoModalOpen = $state(false);

	function openPhoto(record: BehaviorRecord) {
		const pointsLabel = record.points > 0 ? `+${record.points}` : `${record.points}`;
		viewingPhoto = {
			id: record.id,
			title: `รูปหลักฐาน (${pointsLabel} คะแนน) · ${record.student.firstName} ${record.student.lastName}`,
			subtitle: `ห้อง ${record.classroom.name} · ${formatThaiDate(fromDateKey(record.date))} · ${record.category}`
		};
		isPhotoModalOpen = true;
	}

	const termLabel = $derived.by(() => {
		if (selectedTermId === 'active') {
			return academicStore.activeTerm ? `${academicStore.activeTerm.name} (ปัจจุบัน)` : 'ทุกช่วงเวลา';
		}
		if (selectedTermId === 'all') {
			return 'ทุกช่วงเวลาทั้งหมด';
		}
		return academicStore.terms.find((term) => term.id === selectedTermId)?.name ?? 'เลือกภาคเรียน';
	});
</script>

<svelte:head><title>คะแนนความประพฤติ · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !isSignedIn}
	<Forbidden requiredRole="นักเรียน ครู หรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title="คะแนนความประพฤติ"
		subtitle={isStudent
			? 'ตรวจสอบคะแนนความประพฤติคงเหลือ (เริ่มต้น 100 คะแนน) และประวัติการเพิ่ม/ตัดคะแนนของคุณ'
			: 'บันทึกเพิ่ม/ตัดคะแนนความประพฤติ แนบรูปหลักฐาน และแจ้งเตือนเข้ากลุ่ม LINE ห้องเรียน'}
	>
		{#snippet actions()}
			<Button variant="outline" onclick={() => loadBehavior()} disabled={isLoading}>
				<RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช
			</Button>
			{#if isStaff}
				<Button onclick={() => openCreateModal()}><Plus size={16} />บันทึกคะแนน</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if errorMessage}
		<Alert class="mb-6">{errorMessage}</Alert>
	{/if}

	{#if isLoading && !data}
		<PageSkeleton variant="table" />
	{:else if data}
		{#if isStudent}
			<!-- Student own score summary -->
			<section class="card mb-6 p-5 sm:p-6">
				<div class="flex flex-wrap items-center justify-between gap-4">
					<div>
						<p class="field-label">คะแนนความประพฤติคงเหลือ</p>
						<p
							class="figure mt-1 text-[40px] leading-tight {(ownSummary?.currentScore ?? 100) < 80
								? 'text-absent-ink'
								: (ownSummary?.currentScore ?? 100) < 100
									? 'text-late'
									: 'text-present'}"
						>
							{ownSummary?.currentScore ?? 100}
							<span class="text-lead font-normal text-ink-faint">/ {data.baseScore} คะแนน</span>
						</p>
						<p class="mt-1 text-small text-ink-faint">
							{data.termName ?? 'คะแนนสะสมทั้งหมด'}
							{#if ownSummary}
								· เพิ่มคะแนน {ownSummary.addCount} ครั้ง · ตัดคะแนน {ownSummary.deductCount} ครั้ง
							{/if}
						</p>
					</div>
					<div class="flex size-16 items-center justify-center rounded-2xl bg-mark-50 text-mark-700">
						<Award size={32} />
					</div>
				</div>
			</section>
		{:else}
			<!-- Staff summary KPI strip -->
			<div class="mb-6 grid gap-4 sm:grid-cols-3">
				<div class="card p-4 sm:p-5">
					<div class="flex items-center gap-2 text-small font-semibold text-absent-ink">
						<TrendingDown size={16} />นักเรียนคะแนนต่ำกว่า 100
					</div>
					<p class="figure mt-2 text-display text-absent-ink">{deductedStudentCount} <span class="text-body font-normal text-ink-faint">คน</span></p>
					<p class="mt-1 text-caption text-ink-faint">เรียงผู้ที่มีคะแนนน้อยที่สุดไว้ด้านบนสุด</p>
				</div>

				<div class="card p-4 sm:p-5">
					<div class="flex items-center gap-2 text-small font-semibold text-present">
						<TrendingUp size={16} />บันทึกเพิ่มคะแนน (+)
					</div>
					<p class="figure mt-2 text-display text-ink">{totalAddRecords} <span class="text-body font-normal text-ink-faint">รายการ</span></p>
					<p class="mt-1 text-caption text-ink-faint">จิตอาสา ความดี และพฤติกรรมดีเด่น</p>
				</div>

				<div class="card p-4 sm:p-5">
					<div class="flex items-center gap-2 text-small font-semibold text-ink-soft">
						<Award size={16} />บันทึกตัดคะแนน (-)
					</div>
					<p class="figure mt-2 text-display text-ink">{totalDeductRecords} <span class="text-body font-normal text-ink-faint">รายการ</span></p>
					<p class="mt-1 text-caption text-ink-faint">{data.termName ?? 'ทุกช่วงเวลา'}</p>
				</div>
			</div>

			<!-- Staff filters -->
			<section class="card mb-6 space-y-4 p-4 sm:p-5">
				<div class="flex flex-wrap items-center justify-between gap-3">
					<div class="flex flex-wrap items-center gap-2">
						<button
							type="button"
							class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {activeTab === 'summaries'
								? 'border-ink bg-ink text-white'
								: 'border-line bg-white text-ink-soft hover:bg-page'}"
							onclick={() => (activeTab = 'summaries')}
						>
							สรุปคะแนนรายคน ({visibleSummaries.length})
						</button>
						<button
							type="button"
							class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {activeTab === 'records'
								? 'border-ink bg-ink text-white'
								: 'border-line bg-white text-ink-soft hover:bg-page'}"
							onclick={() => (activeTab = 'records')}
						>
							ประวัติการบันทึก ({visibleRecords.length})
						</button>
					</div>

					{#if myHomeroomIds.length > 0}
						<button
							type="button"
							class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-small font-medium transition-colors {onlyMyRooms
								? 'border-brand-600 bg-brand-50 text-brand-700'
								: 'border-line bg-white text-ink-soft hover:bg-page'}"
							onclick={() => {
								onlyMyRooms = !onlyMyRooms;
								if (onlyMyRooms && selectedRoomId !== 'all' && !myHomeroomIds.includes(selectedRoomId)) {
									selectedRoomId = 'all';
								}
							}}
						>
							<Users size={14} />เฉพาะห้องที่ปรึกษาของฉัน
						</button>
					{/if}
				</div>

				<div class="grid gap-3 border-t border-line pt-3 sm:grid-cols-3">
					<Select.Root type="single" value={selectedTermId} onValueChange={(value) => (selectedTermId = value)}>
						<Select.Trigger class="w-full">{termLabel}</Select.Trigger>
						<Select.Content>
							<Select.Item value="active" label={academicStore.activeTerm ? `${academicStore.activeTerm.name} (ปัจจุบัน)` : 'ทุกช่วงเวลา'} />
							{#each academicStore.terms as term (term.id)}
								<Select.Item value={term.id} label={term.isActive ? `${term.name} (กำลังใช้งาน)` : term.name} />
							{/each}
							<Select.Item value="all" label="ทุกช่วงเวลาทั้งหมด" />
						</Select.Content>
					</Select.Root>

					<Select.Root type="single" value={selectedRoomId} onValueChange={(value) => (selectedRoomId = value)}>
						<Select.Trigger class="w-full">
							{selectedRoomId === 'all' ? 'ทุกห้องเรียน' : (classroomStore.getById(selectedRoomId)?.name ?? 'ทุกห้องเรียน')}
						</Select.Trigger>
						<Select.Content>
							<Select.Item value="all" label="ทุกห้องเรียน" />
							{#each classroomStore.classrooms.filter((room) => !onlyMyRooms || myHomeroomIds.length === 0 || myHomeroomIds.includes(room.id)) as room (room.id)}
								<Select.Item value={room.id} label={room.name} />
							{/each}
						</Select.Content>
					</Select.Root>

					<div class="relative">
						<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
						<Input class="pl-9" placeholder="ค้นหาชื่อ รหัส ห้อง หรือเหตุผล..." bind:value={searchQuery} />
					</div>
				</div>
			</section>
		{/if}

		<!-- Staff: Student summaries tab -->
		{#if isStaff && activeTab === 'summaries'}
			{#if visibleSummaries.length === 0}
				<section class="card flex flex-col items-center justify-center px-6 py-14 text-center">
					<Award size={36} class="text-ink-faint" />
					<h2 class="mt-3 text-title font-semibold text-ink">ยังไม่มีบันทึกคะแนนความประพฤติ</h2>
					<p class="mt-1 text-body text-ink-faint">เลือกห้องเรียนเพื่อดูรายชื่อนักเรียนทั้งหมด หรือกด "บันทึกคะแนน" เพื่อเริ่มบันทึก</p>
				</section>
			{:else}
				<section class="card overflow-hidden">
					<div class="border-b border-line px-5 py-3.5">
						<h2 class="text-title font-semibold">คะแนนความประพฤติรายคน ({visibleSummaries.length} คน)</h2>
					</div>
					<ul class="divide-y divide-line">
						{#each visibleSummaries as item (item.student.id)}
							<li class="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
								<div class="flex min-w-0 items-center gap-3">
									<UserAvatar
										src={avatarStore.getUrl('STUDENT', item.student.id, item.student.hasAvatar)}
										name={`${item.student.firstName} ${item.student.lastName}`}
										size="md"
									/>
									<div class="min-w-0">
										<div class="flex flex-wrap items-center gap-2">
											<a href="/report/student/{item.student.id}" class="inline-flex min-h-9 items-center truncate text-lead font-semibold text-ink hover:text-brand-700 hover:underline">
												{item.student.prefix}{item.student.firstName} {item.student.lastName}
											</a>
											<Badge>{item.classroom.name}</Badge>
										</div>
										<p class="mt-0.5 text-small text-ink-faint">
											รหัส <span class="mono">{item.student.code}</span> · เลขที่ {item.student.number}
											· บันทึก {item.recordCount} ครั้ง (+{item.addCount} / -{item.deductCount})
										</p>
									</div>
								</div>

								<div class="flex items-center gap-3">
									<div class="text-right">
										<p
											class="figure text-title tabular-nums {item.currentScore < 80
												? 'text-absent-ink'
												: item.currentScore < 100
													? 'text-late'
													: 'text-present'}"
										>
											{item.currentScore} คะแนน
										</p>
										{#if item.delta !== 0}
											<p class="text-caption text-ink-faint tabular-nums">
												สุทธิ {item.delta > 0 ? `+${item.delta}` : item.delta}
											</p>
										{/if}
									</div>
									<Button variant="row" onclick={() => openCreateModal({ classroomId: item.classroom.id, studentId: item.student.id })}>
										<Plus size={13} />บันทึก
									</Button>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{:else}
			<!-- Records list (student always sees this, staff sees it on 'records' tab) -->
			{#if visibleRecords.length === 0}
				<section class="card flex flex-col items-center justify-center px-6 py-14 text-center">
					<Award size={36} class="text-ink-faint" />
					<h2 class="mt-3 text-title font-semibold text-ink">ยังไม่มีรายการบันทึกคะแนนความประพฤติ</h2>
					<p class="mt-1 text-body text-ink-faint">
						{isStudent ? 'ยอดเยี่ยม! คุณยังมีคะแนนความประพฤติเต็ม 100 คะแนน' : 'เมื่อมีการเพิ่มหรือตัดคะแนน ประวัติทั้งหมดจะแสดงที่นี่'}
					</p>
				</section>
			{:else}
				<section class="card overflow-hidden">
					<div class="border-b border-line px-5 py-3.5">
						<h2 class="text-title font-semibold">
							{isStudent ? 'ประวัติคะแนนความประพฤติของฉัน' : 'ประวัติการบันทึกทั้งหมด'} ({visibleRecords.length})
						</h2>
					</div>
					<ul class="divide-y divide-line">
						{#each visibleRecords as record (record.id)}
							<li class="p-4 sm:px-5">
								<div class="flex flex-wrap items-start justify-between gap-3">
									<div class="flex min-w-0 items-start gap-3">
										<span
											class="mono mt-0.5 flex h-10 min-w-14 shrink-0 items-center justify-center rounded-xl border px-2 text-lead font-semibold tabular-nums {record.points > 0
												? 'border-present/30 bg-present-50 text-present-ink'
												: 'border-absent-200 bg-absent-50 text-absent-ink'}"
										>
											{record.points > 0 ? `+${record.points}` : record.points}
										</span>
										<div class="min-w-0 space-y-1">
											<div class="flex flex-wrap items-center gap-2">
												{#if isStaff}
													<span class="text-lead font-semibold text-ink">
														{record.student.prefix}{record.student.firstName} {record.student.lastName}
													</span>
													<Badge>{record.classroom.name}</Badge>
												{/if}
												<Badge>{record.category}</Badge>
												<span class="text-small text-ink-faint">{formatThaiDate(fromDateKey(record.date))}</span>
											</div>
											<p class="text-body whitespace-pre-line text-ink">{record.reason}</p>
											<p class="text-caption text-ink-faint">บันทึกโดย {record.recordedByName}</p>
										</div>
									</div>

									<div class="flex flex-wrap items-center gap-2">
										{#if record.hasPhoto}
											<Button variant="row" onclick={() => openPhoto(record)}>
												<ImageIcon size={14} />ดูรูปหลักฐาน
											</Button>
										{/if}
										{#if canDeleteRecord(record)}
											<Button variant="row-destructive" onclick={() => deleteRecord(record)}>
												<Trash2 size={14} />ลบ
											</Button>
										{/if}
									</div>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			{/if}
		{/if}
	{/if}

	<!-- Create behavior record modal -->
	<Modal bind:open={isCreateModalOpen} title="บันทึกคะแนนความประพฤติ" size="lg">
		<form class="space-y-4" onsubmit={submitRecord}>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<Label>ห้องเรียน</Label>
					<Select.Root type="single" value={formRoomId} onValueChange={handleFormRoomChange}>
						<Select.Trigger class="w-full">
							{classroomStore.getById(formRoomId)?.name ?? 'เลือกห้องเรียน'}
						</Select.Trigger>
						<Select.Content>
							{#each classroomStore.classrooms as room (room.id)}
								<Select.Item value={room.id} label={room.name} />
							{/each}
						</Select.Content>
					</Select.Root>
				</div>

				<div>
					<Label>นักเรียน</Label>
					<Select.Root type="single" value={formStudentId} onValueChange={(value) => (formStudentId = value)}>
						<Select.Trigger class="w-full">
							{#if formRoomStudents.find((s) => s.id === formStudentId)}
								{@const picked = formRoomStudents.find((s) => s.id === formStudentId)!}
								เลขที่ {picked.number} {picked.firstName} {picked.lastName}
							{:else}
								เลือกนักเรียน
							{/if}
						</Select.Trigger>
						<Select.Content>
							{#each formRoomStudents as student (student.id)}
								<Select.Item value={student.id} label={`เลขที่ ${student.number} ${student.prefix}${student.firstName} ${student.lastName}`} />
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
			</div>

			<!-- Direction toggle -->
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class="flex h-11 items-center justify-center gap-2 rounded-lg border text-body font-semibold transition-colors {formDirection === 'deduct'
						? 'border-absent-ink bg-absent-50 text-absent-ink ring-2 ring-absent-ink/20'
						: 'border-line bg-white text-ink-soft hover:bg-page'}"
					onclick={() => (formDirection = 'deduct')}
				>
					<Minus size={16} />ตัดคะแนน (-)
				</button>
				<button
					type="button"
					class="flex h-11 items-center justify-center gap-2 rounded-lg border text-body font-semibold transition-colors {formDirection === 'add'
						? 'border-present bg-present-50 text-present-ink ring-2 ring-present/20'
						: 'border-line bg-white text-ink-soft hover:bg-page'}"
					onclick={() => (formDirection = 'add')}
				>
					<Plus size={16} />เพิ่มคะแนน (+)
				</button>
			</div>

			<!-- Quick presets -->
			<div>
				<p class="field-label mb-1.5">รายการด่วน</p>
				<div class="flex flex-wrap gap-1.5">
					{#each PRESETS.filter((preset) => preset.direction === formDirection) as preset}
						<button
							type="button"
							class="rounded-md border border-line bg-page/70 px-2.5 py-1 text-caption text-ink-soft hover:border-ink/30 hover:bg-page hover:text-ink"
							onclick={() => applyPreset(preset)}
						>
							{preset.reason} ({preset.direction === 'add' ? `+${preset.points}` : `-${preset.points}`})
						</button>
					{/each}
				</div>
			</div>

			<div class="grid gap-3 sm:grid-cols-3">
				<div>
					<Label for="behavior-points">จำนวนคะแนน</Label>
					<Input id="behavior-points" type="number" min={1} max={100} required bind:value={formPoints} />
				</div>
				<div>
					<Label>หมวดหมู่</Label>
					<Select.Root type="single" value={formCategory} onValueChange={(value) => (formCategory = value)}>
						<Select.Trigger class="w-full">{formCategory}</Select.Trigger>
						<Select.Content>
							{#each CATEGORIES as cat}
								<Select.Item value={cat} label={cat} />
							{/each}
						</Select.Content>
					</Select.Root>
				</div>
				<div>
					<Label>วันที่</Label>
					<DatePicker bind:value={formDate} min="2024-01-01" max={TODAY_KEY} label="วันที่บันทึก" align="left" />
				</div>
			</div>

			<div>
				<Label for="behavior-reason">รายละเอียด / เหตุผล</Label>
				<textarea
					id="behavior-reason"
					rows="3"
					maxlength="500"
					required
					placeholder="ระบุพฤติกรรมหรือเหตุการณ์ที่บันทึก"
					class="input min-h-[80px] w-full resize-y py-2"
					bind:value={formReason}
				></textarea>
			</div>

			<div>
				<Label>แนบรูปหลักฐาน <span class="font-normal text-ink-faint">(ไม่บังคับ · เก็บอย่างปลอดภัยบน R2)</span></Label>
				<input bind:this={formFileInput} type="file" accept="image/*" class="hidden" onchange={handleFileChange} />
				<div class="mt-1 flex flex-wrap items-center gap-2">
					<Button type="button" variant="outline" onclick={() => formFileInput?.click()}>
						<Upload size={15} />{formFile ? 'เปลี่ยนรูปหลักฐาน' : 'เลือกรูปหลักฐาน'}
					</Button>
					{#if formFile}
						<Badge>{formFile.name}</Badge>
						<Button
							type="button"
							variant="row-destructive"
							onclick={() => {
								formFile = null;
								if (formFileInput) {
									formFileInput.value = '';
								}
							}}
						>
							<X size={13} />เอาออก
						</Button>
					{/if}
				</div>
			</div>

			<label class="inline-flex cursor-pointer items-center gap-2 text-small text-ink">
				<Checkbox bind:checked={formNotifyLine} />
				<span>แจ้งเตือนเข้ากลุ่ม LINE ห้องเรียน (หากห้องนี้ผูกกลุ่ม LINE ไว้แล้ว)</span>
			</label>

			<div class="flex justify-end gap-2 pt-2">
				<Button type="button" variant="outline" onclick={() => (isCreateModalOpen = false)} disabled={isSubmitting}>ยกเลิก</Button>
				<Button type="submit" variant={formDirection === 'deduct' ? 'destructive' : 'default'} disabled={isSubmitting || !formStudentId || !formReason.trim()}>
					{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}
					{formDirection === 'add' ? `บันทึกเพิ่ม +${Math.abs(Number(formPoints) || 0)} คะแนน` : `บันทึกตัด -${Math.abs(Number(formPoints) || 0)} คะแนน`}
				</Button>
			</div>
		</form>
	</Modal>

	<ProtectedImageModal
		bind:open={isPhotoModalOpen}
		title={viewingPhoto?.title ?? 'รูปหลักฐาน'}
		subtitle={viewingPhoto?.subtitle ?? ''}
		fetchBlob={viewingPhoto ? (signal) => behaviorStore.fetchPhotoBlob(viewingPhoto!.id, signal) : null}
	/>
{/if}
