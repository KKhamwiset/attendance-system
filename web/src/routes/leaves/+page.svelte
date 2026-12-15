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
	import type { LeaveRequest, LeaveRequestStatus, LeaveType } from '#lib/types.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { leaveStore } from '#lib/stores/leaves.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { formatThaiDate, fromDateKey, TODAY_KEY } from '#lib/utils/date.js';
	import {
		CalendarCheck2,
		Check,
		CircleAlert,
		Clock,
		FileText,
		Image as ImageIcon,
		LoaderCircle,
		Plus,
		RefreshCw,
		Search,
		Trash2,
		Upload,
		Users,
		X
	} from '@lucide/svelte';

	const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
		SICK: 'ลาป่วย',
		PERSONAL: 'ลากิจ',
		OTHER: 'ลาอื่นๆ'
	};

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

	const manageableClassrooms = $derived.by(() => {
		if (authStore.role === 'admin') {
			return classroomStore.classrooms;
		}
		if (authStore.role === 'teacher') {
			const mySet = new Set(myHomeroomIds);
			return classroomStore.classrooms.filter((room) => mySet.has(room.id));
		}
		return [];
	});

	function canManageRoom(roomId: string) {
		if (authStore.role === 'admin') {
			return true;
		}
		return authStore.role === 'teacher' && myHomeroomIds.includes(roomId);
	}

	let leaves = $state<LeaveRequest[]>([]);
	let isLoading = $state(false);
	let errorMessage = $state('');

	// Staff filters
	let statusTab = $state<'ALL' | LeaveRequestStatus>('PENDING');
	let onlyMyRooms = $state(false);
	let selectedRoomId = $state('all');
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

	async function loadLeaves() {
		if (!isSignedIn) {
			return;
		}
		isLoading = true;
		errorMessage = '';
		try {
			leaves = await leaveStore.list();
			if (isStaff) {
				leaveStore.pendingLeaves = leaves.filter((leave) => leave.status === 'PENDING');
			}
		} catch (error) {
			errorMessage = error instanceof Error ? error.message : 'โหลดรายการใบลาไม่สำเร็จ';
		} finally {
			isLoading = false;
		}
	}

	$effect(() => {
		if (isSignedIn) {
			void loadLeaves();
		}
	});

	const filteredLeaves = $derived.by(() => {
		const mySet = new Set(myHomeroomIds);
		const query = searchQuery.trim().toLowerCase();
		return leaves.filter((leave) => {
			if (isStaff) {
				if (statusTab !== 'ALL' && leave.status !== statusTab) {
					return false;
				}
				if (onlyMyRooms && myHomeroomIds.length > 0 && !mySet.has(leave.classroomId)) {
					return false;
				}
				if (selectedRoomId !== 'all' && leave.classroomId !== selectedRoomId) {
					return false;
				}
				if (query) {
					const fullName = `${leave.student.prefix}${leave.student.firstName} ${leave.student.lastName}`.toLowerCase();
					const matchesName = fullName.includes(query);
					const matchesCode = leave.student.code.toLowerCase().includes(query);
					const matchesRoom = leave.classroom.name.toLowerCase().includes(query);
					const matchesReason = leave.reason.toLowerCase().includes(query);
					if (!matchesName && !matchesCode && !matchesRoom && !matchesReason) {
						return false;
					}
				}
			}
			return true;
		});
	});

	const scopedLeaves = $derived.by(() => {
		if (!isStaff || !onlyMyRooms || myHomeroomIds.length === 0) {
			return leaves;
		}
		const mySet = new Set(myHomeroomIds);
		return leaves.filter((leave) => mySet.has(leave.classroomId));
	});

	const pendingCount = $derived(scopedLeaves.filter((leave) => leave.status === 'PENDING').length);
	const approvedCount = $derived(scopedLeaves.filter((leave) => leave.status === 'APPROVED').length);
	const rejectedCount = $derived(scopedLeaves.filter((leave) => leave.status === 'REJECTED').length);

	// ----- Create Leave Form (student inline OR staff modal) -----
	let isCreateModalOpen = $state(false);
	let formRoomId = $state('');
	let formStudentId = $state('');
	let formType = $state<LeaveType>('SICK');
	let formStartDate = $state(TODAY_KEY);
	let formEndDate = $state(TODAY_KEY);
	let formReason = $state('');
	let formAutoApprove = $state(true);
	let formFile = $state<File | null>(null);
	let formFileInput = $state<HTMLInputElement>();
	let isSubmitting = $state(false);

	const formRoomStudents = $derived(formRoomId ? studentStore.getByClassroom(formRoomId) : []);

	function openStaffCreateModal() {
		formRoomId = manageableClassrooms[0]?.id ?? '';
		formStudentId = formRoomId ? (studentStore.getByClassroom(formRoomId)[0]?.id ?? '') : '';
		formType = 'SICK';
		formStartDate = TODAY_KEY;
		formEndDate = TODAY_KEY;
		formReason = '';
		formAutoApprove = true;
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

	function handleFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		formFile = input.files?.[0] ?? null;
	}

	async function submitLeave(event: SubmitEvent) {
		event.preventDefault();
		if (isSubmitting) {
			return;
		}
		if (!formReason.trim()) {
			toastStore.show('กรุณาระบุเหตุผลการลา', 'error');
			return;
		}
		if (formStartDate > formEndDate) {
			toastStore.show('วันที่เริ่มลาต้องไม่หลังวันที่สิ้นสุด', 'error');
			return;
		}
		if (isStaff && !formStudentId) {
			toastStore.show('กรุณาเลือกนักเรียน', 'error');
			return;
		}
		isSubmitting = true;
		try {
			const ok = await toastStore.runAction(
				async () => {
					let created = await leaveStore.create({
						studentId: isStaff ? formStudentId : undefined,
						type: formType,
						startDate: formStartDate,
						endDate: formEndDate,
						reason: formReason.trim(),
						autoApprove: isStaff ? formAutoApprove : false
					});
					if (formFile) {
						created = await leaveStore.uploadAttachment(created.id, formFile);
					}
					leaves = [created, ...leaves.filter((item) => item.id !== created.id)];
				},
				isStaff && formAutoApprove ? 'บันทึกและอนุมัติใบลาแล้ว' : 'ส่งคำขอลาออนไลน์แล้ว',
				formFile ? 'กำลังส่งใบลาและอัปโหลดไฟล์แนบ...' : 'กำลังส่งคำขอลา...'
			);
			if (ok) {
				formReason = '';
				formFile = null;
				if (formFileInput) {
					formFileInput.value = '';
				}
				isCreateModalOpen = false;
			}
		} finally {
			isSubmitting = false;
		}
	}

	// ----- Review (approve / reject) -----
	let reviewingLeave = $state<LeaveRequest | null>(null);
	let reviewDecision = $state<'APPROVED' | 'REJECTED'>('APPROVED');
	let reviewNote = $state('');
	let isReviewModalOpen = $state(false);
	let isReviewing = $state(false);

	function openReviewModal(leave: LeaveRequest, decision: 'APPROVED' | 'REJECTED') {
		reviewingLeave = leave;
		reviewDecision = decision;
		reviewNote = '';
		isReviewModalOpen = true;
	}

	async function confirmReview() {
		if (!reviewingLeave || isReviewing) {
			return;
		}
		const target = reviewingLeave;
		const decision = reviewDecision;
		isReviewing = true;
		try {
			const ok = await toastStore.runAction(
				async () => {
					const updated = await leaveStore.review(target.id, {
						status: decision,
						reviewNote: reviewNote.trim() || null
					});
					leaves = leaves.map((item) => (item.id === updated.id ? updated : item));
				},
				decision === 'APPROVED' ? 'อนุมัติใบลาแล้ว (ระบบจะตั้งสถานะ "ลา" อัตโนมัติตอนเช็คชื่อ)' : 'บันทึกผลการไม่อนุมัติแล้ว',
				'กำลังบันทึกผลการพิจารณา...'
			);
			if (ok) {
				isReviewModalOpen = false;
			}
		} finally {
			isReviewing = false;
		}
	}

	async function deleteLeave(leave: LeaveRequest) {
		const message = isStudent
			? 'ต้องการยกเลิกคำขอลานี้ใช่หรือไม่?'
			: `ต้องการลบใบลาของ ${leave.student.prefix}${leave.student.firstName} ${leave.student.lastName} ใช่หรือไม่?`;
		if (!confirm(message)) {
			return;
		}
		await toastStore.runAction(
			async () => {
				await leaveStore.remove(leave.id);
				leaves = leaves.filter((item) => item.id !== leave.id);
			},
			isStudent ? 'ยกเลิกคำขอลาแล้ว' : 'ลบใบลาแล้ว'
		);
	}

	// ----- Attachment viewer -----
	let viewingAttachment = $state<{ id: string; title: string; subtitle: string } | null>(null);
	let isAttachmentModalOpen = $state(false);

	function openAttachment(leave: LeaveRequest) {
		viewingAttachment = {
			id: leave.id,
			title: `เอกสารแนบใบ${LEAVE_TYPE_LABELS[leave.type]} · ${leave.student.firstName} ${leave.student.lastName}`,
			subtitle: `ห้อง ${leave.classroom.name} · ${formatDateRange(leave.startDate, leave.endDate)}`
		};
		isAttachmentModalOpen = true;
	}

	function formatDateRange(startKey: string, endKey: string) {
		if (startKey === endKey) {
			return formatThaiDate(fromDateKey(startKey));
		}
		return `${formatThaiDate(fromDateKey(startKey))} – ${formatThaiDate(fromDateKey(endKey))}`;
	}
</script>

<svelte:head><title>ใบลาออนไลน์ · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !isSignedIn}
	<Forbidden requiredRole="นักเรียน ครู หรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title="ระบบใบลาออนไลน์"
		subtitle={isStudent
			? 'ยื่นใบลาพร้อมแนบใบรับรองแพทย์ — เมื่อครูที่ปรึกษาอนุมัติ ระบบจะตั้งสถานะ "ลา" ให้อัตโนมัติทุกคาบ'
			: 'ตรวจสอบและอนุมัติใบลาของนักเรียน — ใบลาที่อนุมัติแล้วจะตั้งสถานะ "ลา" อัตโนมัติในหน้าเช็คชื่อ'}
	>
		{#snippet actions()}
			<Button variant="outline" onclick={() => loadLeaves()} disabled={isLoading}>
				<RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช
			</Button>
			{#if isStaff && manageableClassrooms.length > 0}
				<Button onclick={openStaffCreateModal}><Plus size={16} />บันทึกใบลาแทนนักเรียน</Button>
			{/if}
		{/snippet}
	</PageHeader>

	{#if errorMessage}
		<Alert class="mb-6">{errorMessage}</Alert>
	{/if}

	{#if isStudent}
		<!-- Student: inline leave request form -->
		<section class="card mb-6 p-5 sm:p-6">
			<h2 class="text-title font-semibold">ยื่นใบลาใหม่</h2>
			<p class="mt-1 text-small text-ink-faint">คำขอจะส่งถึงครูที่ปรึกษาประจำห้องเพื่อพิจารณาอนุมัติ</p>

			<form class="mt-5 space-y-4" onsubmit={submitLeave}>
				<div class="grid gap-4 sm:grid-cols-3">
					<div>
						<Label>ประเภทการลา</Label>
						<Select.Root type="single" value={formType} onValueChange={(value) => (formType = value as LeaveType)}>
							<Select.Trigger class="w-full">{LEAVE_TYPE_LABELS[formType]}</Select.Trigger>
							<Select.Content>
								<Select.Item value="SICK" label="ลาป่วย" />
								<Select.Item value="PERSONAL" label="ลากิจ" />
								<Select.Item value="OTHER" label="ลาอื่นๆ" />
							</Select.Content>
						</Select.Root>
					</div>
					<div>
						<Label>ตั้งแต่วันที่</Label>
						<DatePicker
							bind:value={formStartDate}
							min="2024-01-01"
							max="2035-12-31"
							label="วันที่เริ่มลา"
							align="left"
							class="w-full"
						/>
					</div>
					<div>
						<Label>ถึงวันที่</Label>
						<DatePicker
							bind:value={formEndDate}
							min={formStartDate || '2024-01-01'}
							max="2035-12-31"
							label="วันที่สิ้นสุดการลา"
							align="left"
							class="w-full"
						/>
					</div>
				</div>

				<div>
					<Label for="leave-reason">เหตุผลการลา</Label>
					<textarea
						id="leave-reason"
						rows="3"
						maxlength="500"
						required
						placeholder="เช่น มีไข้สูงและไปพบแพทย์ หรือติดธุระครอบครัว"
						class="input min-h-[84px] w-full resize-y py-2"
						bind:value={formReason}
					></textarea>
				</div>

				<div>
					<Label>แนบใบรับรองแพทย์ / รูปหลักฐาน <span class="font-normal text-ink-faint">(ไม่บังคับ · JPG, PNG, WebP)</span></Label>
					<input bind:this={formFileInput} type="file" accept="image/*" class="hidden" onchange={handleFileChange} />
					<div class="mt-1 flex flex-wrap items-center gap-2">
						<Button type="button" variant="outline" onclick={() => formFileInput?.click()}>
							<Upload size={15} />{formFile ? 'เปลี่ยนรูปแนบ' : 'เลือกรูปแนบ'}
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

				<div class="pt-1">
					<Button type="submit" disabled={isSubmitting || !formReason.trim()}>
						{#if isSubmitting}<LoaderCircle size={16} class="animate-spin" />{:else}<FileText size={16} />{/if}
						ส่งคำขอลา
					</Button>
				</div>
			</form>
		</section>
	{:else}
		<!-- Staff: filter bar -->
		<section class="card mb-6 space-y-4 p-4 sm:p-5">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex flex-wrap items-center gap-2">
					<button
						type="button"
						class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {statusTab === 'PENDING'
							? 'border-ink bg-ink text-white'
							: 'border-line bg-white text-ink-soft hover:bg-page'}"
						onclick={() => (statusTab = 'PENDING')}
					>
						รออนุมัติ ({pendingCount})
					</button>
					<button
						type="button"
						class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {statusTab === 'APPROVED'
							? 'border-present bg-present text-white'
							: 'border-line bg-white text-ink-soft hover:bg-page'}"
						onclick={() => (statusTab = 'APPROVED')}
					>
						อนุมัติแล้ว ({approvedCount})
					</button>
					<button
						type="button"
						class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {statusTab === 'REJECTED'
							? 'border-absent-ink bg-absent-ink text-white'
							: 'border-line bg-white text-ink-soft hover:bg-page'}"
						onclick={() => (statusTab = 'REJECTED')}
					>
						ไม่อนุมัติ ({rejectedCount})
					</button>
					<button
						type="button"
						class="rounded-full border px-3.5 py-1.5 text-small font-medium transition-colors {statusTab === 'ALL'
							? 'border-ink bg-ink text-white'
							: 'border-line bg-white text-ink-soft hover:bg-page'}"
						onclick={() => (statusTab = 'ALL')}
					>
						ทั้งหมด ({scopedLeaves.length})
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

			<div class="grid gap-3 border-t border-line pt-3 sm:grid-cols-[220px_minmax(0,1fr)]">
				<Select.Root type="single" value={selectedRoomId} onValueChange={(value) => (selectedRoomId = value)}>
					<Select.Trigger class="w-full">
						{selectedRoomId === 'all' ? 'ทุกห้องเรียน' : (classroomStore.getById(selectedRoomId)?.name ?? 'ทุกห้องเรียน')}
					</Select.Trigger>
					<Select.Content>
						<Select.Item value="all" label="ทุกห้องเรียน" />
						{#each onlyMyRooms && myHomeroomIds.length > 0 ? manageableClassrooms : classroomStore.classrooms as room (room.id)}
							<Select.Item value={room.id} label={room.name} />
						{/each}
					</Select.Content>
				</Select.Root>

				<div class="relative">
					<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint" />
					<Input class="pl-9" placeholder="ค้นหาชื่อนักเรียน รหัส ห้อง หรือเหตุผล..." bind:value={searchQuery} />
				</div>
			</div>
		</section>
	{/if}

	<!-- List -->
	{#if isLoading && leaves.length === 0}
		<PageSkeleton variant="table" />
	{:else if filteredLeaves.length === 0}
		<section class="card flex flex-col items-center justify-center px-6 py-14 text-center">
			<CalendarCheck2 size={36} class="text-ink-faint" />
			<h2 class="mt-3 text-title font-semibold text-ink">
				{isStudent ? 'ยังไม่มีประวัติการยื่นใบลา' : 'ไม่มีรายการใบลาในหมวดนี้'}
			</h2>
			<p class="mt-1 text-body text-ink-faint">
				{isStudent ? 'เมื่อคุณส่งคำขอลา สถานะการอนุมัติจะแสดงที่นี่' : 'รายการใบลาที่นักเรียนส่งเข้ามาจะปรากฏที่นี่ทันที'}
			</p>
		</section>
	{:else}
		<section class="card overflow-hidden">
			<div class="border-b border-line px-5 py-3.5">
				<h2 class="text-title font-semibold">{isStudent ? 'ประวัติการยื่นใบลาของฉัน' : 'รายการใบลา'} ({filteredLeaves.length})</h2>
			</div>
			<ul class="divide-y divide-line">
				{#each filteredLeaves as leave (leave.id)}
					<li class="p-4 sm:px-5 sm:py-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="flex min-w-0 items-start gap-3">
								<UserAvatar
									src={avatarStore.getUrl('STUDENT', leave.student.id, leave.student.hasAvatar)}
									name={`${leave.student.firstName} ${leave.student.lastName}`}
									size="md"
								/>
								<div class="min-w-0 space-y-1">
									<div class="flex flex-wrap items-center gap-2">
										<span class="text-lead font-semibold text-ink">
											{leave.student.prefix}{leave.student.firstName} {leave.student.lastName}
										</span>
										<Badge>{leave.classroom.name}</Badge>
										<Badge>{LEAVE_TYPE_LABELS[leave.type]}</Badge>
										{#if leave.status === 'PENDING'}
											<Badge><Clock size={13} class="shrink-0 text-late" />รออนุมัติ</Badge>
										{:else if leave.status === 'APPROVED'}
											<Badge><Check size={13} class="shrink-0 text-present" />อนุมัติแล้ว</Badge>
										{:else}
											<Badge variant="destructive"><CircleAlert size={13} class="shrink-0 text-absent" />ไม่อนุมัติ</Badge>
										{/if}
									</div>

									<p class="text-small font-medium text-ink-soft">
										วันที่ลา: {formatDateRange(leave.startDate, leave.endDate)}
									</p>
									<p class="text-body whitespace-pre-line text-ink">{leave.reason}</p>

									{#if leave.reviewedByName}
										<p class="text-caption text-ink-faint">
											{leave.status === 'APPROVED' ? 'อนุมัติโดย' : 'พิจารณาโดย'} {leave.reviewedByName}
											{#if leave.reviewNote}
												· หมายเหตุ: <span class="text-ink-soft">{leave.reviewNote}</span>
											{/if}
										</p>
									{/if}
								</div>
							</div>

							<div class="flex flex-wrap items-center gap-2">
								{#if leave.hasAttachment}
									<Button variant="row" onclick={() => openAttachment(leave)}>
										<ImageIcon size={14} />ดูเอกสารแนบ
									</Button>
								{/if}

								{#if isStaff && leave.status === 'PENDING' && canManageRoom(leave.classroomId)}
									<Button variant="default" onclick={() => openReviewModal(leave, 'APPROVED')}>
										<Check size={15} />อนุมัติ
									</Button>
									<Button variant="outline-destructive" onclick={() => openReviewModal(leave, 'REJECTED')}>
										<X size={15} />ไม่อนุมัติ
									</Button>
								{/if}

								{#if (isStudent && leave.status === 'PENDING') || (isStaff && canManageRoom(leave.classroomId))}
									<Button variant="row-destructive" onclick={() => deleteLeave(leave)}>
										<Trash2 size={14} />{isStudent ? 'ยกเลิก' : 'ลบ'}
									</Button>
								{/if}
							</div>
						</div>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Staff create leave modal -->
	<Modal bind:open={isCreateModalOpen} title="บันทึกใบลาแทนนักเรียน">
		<form class="space-y-4" onsubmit={submitLeave}>
			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<Label>ห้องเรียน</Label>
					<Select.Root type="single" value={formRoomId} onValueChange={handleFormRoomChange}>
						<Select.Trigger class="w-full">
							{classroomStore.getById(formRoomId)?.name ?? 'เลือกห้องเรียน'}
						</Select.Trigger>
						<Select.Content>
							{#each manageableClassrooms as room (room.id)}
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

			<div class="grid gap-3 sm:grid-cols-3">
				<div>
					<Label>ประเภทการลา</Label>
					<Select.Root type="single" value={formType} onValueChange={(value) => (formType = value as LeaveType)}>
						<Select.Trigger class="w-full">{LEAVE_TYPE_LABELS[formType]}</Select.Trigger>
						<Select.Content>
							<Select.Item value="SICK" label="ลาป่วย" />
							<Select.Item value="PERSONAL" label="ลากิจ" />
							<Select.Item value="OTHER" label="ลาอื่นๆ" />
						</Select.Content>
					</Select.Root>
				</div>
				<div>
					<Label>ตั้งแต่วันที่</Label>
					<DatePicker bind:value={formStartDate} min="2024-01-01" max="2035-12-31" label="วันที่เริ่มลา" align="left" class="w-full" />
				</div>
				<div>
					<Label>ถึงวันที่</Label>
					<DatePicker bind:value={formEndDate} min={formStartDate || '2024-01-01'} max="2035-12-31" label="วันที่สิ้นสุดการลา" align="left" class="w-full" />
				</div>
			</div>

			<div>
				<Label for="staff-leave-reason">เหตุผลการลา</Label>
				<textarea
					id="staff-leave-reason"
					rows="3"
					maxlength="500"
					required
					placeholder="เช่น ผู้ปกครองโทรแจ้งลาป่วย"
					class="input min-h-[80px] w-full resize-y py-2"
					bind:value={formReason}
				></textarea>
			</div>

			<div>
				<Label>แนบเอกสาร / รูปภาพ <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></Label>
				<input bind:this={formFileInput} type="file" accept="image/*" class="hidden" onchange={handleFileChange} />
				<div class="mt-1 flex flex-wrap items-center gap-2">
					<Button type="button" variant="outline" onclick={() => formFileInput?.click()}>
						<Upload size={15} />{formFile ? 'เปลี่ยนรูปแนบ' : 'เลือกรูปแนบ'}
					</Button>
					{#if formFile}
						<Badge>{formFile.name}</Badge>
					{/if}
				</div>
			</div>

			<label class="inline-flex cursor-pointer items-center gap-2 text-small text-ink">
				<Checkbox bind:checked={formAutoApprove} />
				<span>อนุมัติทันที (ตั้งสถานะ "ลา" อัตโนมัติในหน้าเช็คชื่อ)</span>
			</label>

			<div class="flex justify-end gap-2 pt-2">
				<Button type="button" variant="outline" onclick={() => (isCreateModalOpen = false)} disabled={isSubmitting}>ยกเลิก</Button>
				<Button type="submit" disabled={isSubmitting || !formStudentId || !formReason.trim()}>
					{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}บันทึกใบลา
				</Button>
			</div>
		</form>
	</Modal>

	<!-- Review modal -->
	<Modal bind:open={isReviewModalOpen} title={reviewDecision === 'APPROVED' ? 'ยืนยันการอนุมัติใบลา' : 'ไม่อนุมัติใบลา'}>
		{#if reviewingLeave}
			<p class="text-body text-ink-soft">
				<strong class="font-semibold text-ink">
					{reviewingLeave.student.prefix}{reviewingLeave.student.firstName} {reviewingLeave.student.lastName}
				</strong>
				({reviewingLeave.classroom.name}) · {LEAVE_TYPE_LABELS[reviewingLeave.type]} วันที่ {formatDateRange(reviewingLeave.startDate, reviewingLeave.endDate)}
			</p>
			{#if reviewDecision === 'APPROVED'}
				<p class="mt-2 rounded-lg border border-line bg-page px-3 py-2 text-small text-ink-soft">
					เมื่ออนุมัติแล้ว ครูทุกคาบที่เปิดเช็คชื่อในช่วงวันที่ลาจะเห็นสถานะ <strong>"ลา"</strong> ถูกเลือกไว้ให้อัตโนมัติ (และแจ้งเข้ากลุ่ม LINE ห้องเรียนหากผูกไว้)
				</p>
			{/if}
			<div class="mt-4">
				<Label for="review-note">หมายเหตุถึงนักเรียน <span class="font-normal text-ink-faint">(ไม่บังคับ)</span></Label>
				<Input
					id="review-note"
					maxlength={300}
					placeholder={reviewDecision === 'APPROVED' ? 'เช่น พักผ่อนให้หายไวๆ' : 'เช่น กรุณาแนบใบรับรองแพทย์เพิ่มเติม'}
					bind:value={reviewNote}
				/>
			</div>
		{/if}
		{#snippet footer()}
			<Button variant="outline" onclick={() => (isReviewModalOpen = false)} disabled={isReviewing}>ยกเลิก</Button>
			<Button variant={reviewDecision === 'APPROVED' ? 'default' : 'destructive'} onclick={confirmReview} disabled={isReviewing}>
				{#if isReviewing}<LoaderCircle size={15} class="animate-spin" />{/if}
				{reviewDecision === 'APPROVED' ? 'ยืนยันอนุมัติ' : 'ยืนยันไม่อนุมัติ'}
			</Button>
		{/snippet}
	</Modal>

	<ProtectedImageModal
		bind:open={isAttachmentModalOpen}
		title={viewingAttachment?.title ?? 'เอกสารแนบใบลา'}
		subtitle={viewingAttachment?.subtitle ?? ''}
		fetchBlob={viewingAttachment ? (signal) => leaveStore.fetchAttachmentBlob(viewingAttachment!.id, signal) : null}
	/>
{/if}
