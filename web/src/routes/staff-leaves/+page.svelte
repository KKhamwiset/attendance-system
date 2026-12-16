<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import DatePicker from '#lib/components/ui/DatePicker.svelte';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import type { MySubstitution, StaffLeave, StaffLeaveStatus, StaffLeaveType } from '#lib/types.js';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { TODAY_KEY, formatShortThaiDate } from '#lib/utils/date.js';
	import { Check, LoaderCircle, Plus, RefreshCw, Trash2, X } from '@lucide/svelte';
	import { onMount } from 'svelte';

	const TYPE_LABELS: Record<StaffLeaveType, string> = { SICK: 'ลาป่วย', PERSONAL: 'ลากิจ', OFFICIAL: 'ไปราชการ', OTHER: 'ลาอื่นๆ' };
	const STATUS_LABELS: Record<StaffLeaveStatus, string> = { PENDING: 'รออนุมัติ', APPROVED: 'อนุมัติแล้ว', REJECTED: 'ไม่อนุมัติ' };

	const isAdmin = $derived(authStore.role === 'admin');
	const isTeacher = $derived(authStore.role === 'teacher');

	let leaves = $state<StaffLeave[]>([]);
	let mySubstitutions = $state<MySubstitution[]>([]);
	let statusFilter = $state<StaffLeaveStatus | 'ALL'>('ALL');
	let isLoading = $state(false);
	let errorMessage = $state('');
	const shownLeaves = $derived(statusFilter === 'ALL' ? leaves : leaves.filter((leave) => leave.status === statusFilter));

	// File a leave
	let isFormOpen = $state(false);
	let isSubmitting = $state(false);
	let form = $state({ teacherId: '', type: 'SICK' as StaffLeaveType, startDate: TODAY_KEY, endDate: TODAY_KEY, reason: '' });

	// Review
	let reviewing = $state<StaffLeave | null>(null);
	let reviewNote = $state('');
	let isReviewOpen = $state(false);

	async function load() {
		isLoading = true;
		errorMessage = '';
		try {
			leaves = await apiClient.request<StaffLeave[]>('/staff-leaves');
			if (isTeacher) {
				mySubstitutions = await apiClient.request<MySubstitution[]>('/substitutions/mine');
			}
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isLoading = false;
		}
	}

	function openForm() {
		form = { teacherId: teacherStore.teachers[0]?.id ?? '', type: 'SICK', startDate: TODAY_KEY, endDate: TODAY_KEY, reason: '' };
		isFormOpen = true;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (isSubmitting) {
			return;
		}
		if (form.endDate < form.startDate) {
			toastStore.show('วันสิ้นสุดต้องไม่ก่อนวันเริ่มลา', 'error');
			return;
		}
		isSubmitting = true;
		try {
			await apiClient.request('/staff-leaves', {
				method: 'POST',
				body: {
					type: form.type,
					startDate: form.startDate,
					endDate: form.endDate,
					reason: form.reason.trim(),
					...(isAdmin ? { teacherId: form.teacherId } : {})
				}
			});
			toastStore.show(isAdmin ? 'บันทึกการลาของครูแล้ว (อนุมัติอัตโนมัติ)' : 'ส่งใบลาแล้ว รอผู้บริหารอนุมัติ');
			isFormOpen = false;
			await load();
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isSubmitting = false;
		}
	}

	async function review(status: 'APPROVED' | 'REJECTED') {
		const leave = reviewing;
		if (!leave) {
			return;
		}
		const ok = await toastStore.runAction(
			() => apiClient.request(`/staff-leaves/${leave.id}/review`, { method: 'PATCH', body: { status, reviewNote: reviewNote.trim() || null } }),
			status === 'APPROVED' ? 'อนุมัติแล้ว' : 'บันทึกว่าไม่อนุมัติแล้ว'
		);
		if (ok) {
			isReviewOpen = false;
			await load();
		}
	}

	async function remove(leave: StaffLeave) {
		if (await toastStore.runAction(() => apiClient.request(`/staff-leaves/${leave.id}`, { method: 'DELETE' }), 'ยกเลิกใบลาแล้ว')) {
			await load();
		}
	}

	const dateRange = (leave: StaffLeave) =>
		leave.startDate === leave.endDate ? formatShortThaiDate(leave.startDate) : `${formatShortThaiDate(leave.startDate)} – ${formatShortThaiDate(leave.endDate)}`;

	onMount(() => {
		if (isAdmin || isTeacher) {
			load();
		}
	});
</script>

<svelte:head><title>การลาของครู · ระบบ IT บริหารสถานศึกษา</title></svelte:head>

{#if !isAdmin && !isTeacher}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader
		title="การลาของครู"
		subtitle={isAdmin
			? 'อนุมัติใบลาของครู แล้วไปจัดครูสอนแทนในคาบที่ครูคนนั้นไม่อยู่'
			: 'ยื่นใบลาถึงผู้บริหาร และดูคาบที่คุณได้รับมอบหมายให้สอนแทน'}
	>
		{#snippet actions()}
			<Button variant="outline" onclick={load} disabled={isLoading}><RefreshCw size={15} class={isLoading ? 'animate-spin' : ''} />รีเฟรช</Button>
			{#if isAdmin}
				<Button variant="outline" href="/admin/substitutions">จัดครูสอนแทน</Button>
			{/if}
			<Button onclick={openForm}><Plus size={16} />{isAdmin ? 'บันทึกการลาแทนครู' : 'ยื่นใบลา'}</Button>
		{/snippet}
	</PageHeader>

	{#if errorMessage}
		<Alert class="mb-6">{errorMessage}</Alert>
	{/if}

	{#if isTeacher}
		<section class="card mb-6 p-5">
			<h2 class="text-title font-semibold">คาบที่ฉันต้องสอนแทน (14 วันข้างหน้า)</h2>
			{#if mySubstitutions.length}
				<ul class="mt-3 divide-y divide-line">
					{#each mySubstitutions as item (item.id)}
						<li class="flex flex-wrap justify-between gap-2 py-2 text-body">
							<span>{formatShortThaiDate(item.date)} · คาบ {item.period} · {item.classroom.name}</span>
							<span class="text-ink-faint">{item.subject}{item.absentTeacher ? ` (แทน ${item.absentTeacher.name})` : ''}</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-2 text-body text-ink-faint">ยังไม่มีคาบสอนแทน</p>
			{/if}
		</section>
	{/if}

	<section class="card p-5">
		<div class="mb-4 flex flex-wrap gap-2">
			{#each ['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const as status (status)}
				<Button variant={statusFilter === status ? 'default' : 'outline'} onclick={() => (statusFilter = status)}>
					{status === 'ALL' ? 'ทั้งหมด' : STATUS_LABELS[status]}
					{#if status === 'PENDING'}({leaves.filter((leave) => leave.status === 'PENDING').length}){/if}
				</Button>
			{/each}
		</div>

		{#if shownLeaves.length}
			<ul class="divide-y divide-line">
				{#each shownLeaves as leave (leave.id)}
					<li class="flex flex-wrap items-start justify-between gap-3 py-3">
						<div class="min-w-0">
							<p class="text-body font-medium">
								{#if isAdmin}{leave.teacherName} · {/if}{TYPE_LABELS[leave.type]} · {dateRange(leave)}
							</p>
							<p class="text-small text-ink-faint">{leave.reason}</p>
							{#if leave.affectedPeriods > 0}
								<p class="text-small text-ink-faint">กระทบ {leave.affectedPeriods} คาบตามตารางสอน</p>
							{/if}
							{#if leave.reviewedByName}
								<p class="text-small text-ink-faint">
									{STATUS_LABELS[leave.status]}โดย {leave.reviewedByName}{leave.reviewNote ? `: ${leave.reviewNote}` : ''}
								</p>
							{/if}
						</div>
						<div class="flex items-center gap-2">
							<Badge variant={leave.status === 'REJECTED' ? 'destructive' : 'default'}>{STATUS_LABELS[leave.status]}</Badge>
							{#if isAdmin && leave.status === 'PENDING'}
								<Button
									variant="row"
									onclick={() => {
										reviewing = leave;
										reviewNote = '';
										isReviewOpen = true;
									}}>พิจารณา</Button
								>
							{/if}
							{#if isAdmin || leave.status === 'PENDING'}
								<Button variant="row-destructive" onclick={() => remove(leave)}><Trash2 size={13} />{isAdmin ? 'ลบ' : 'ยกเลิก'}</Button>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="text-body text-ink-faint">{isLoading ? 'กำลังโหลด...' : 'ยังไม่มีใบลา'}</p>
		{/if}
	</section>

	<Modal bind:open={isFormOpen} title={isAdmin ? 'บันทึกการลาแทนครู' : 'ยื่นใบลา'}>
		<form id="staff-leave-form" class="space-y-4" onsubmit={submit}>
			{#if isAdmin}
				<div>
					<Label for="leave-teacher">ครู</Label>
					<select id="leave-teacher" class="input w-full" bind:value={form.teacherId} required>
						{#each teacherStore.teachers as teacher (teacher.id)}
							<option value={teacher.id}>{teacher.name}</option>
						{/each}
					</select>
				</div>
			{/if}
			<div>
				<Label for="leave-type">ประเภทการลา</Label>
				<select id="leave-type" class="input w-full" bind:value={form.type}>
					{#each Object.entries(TYPE_LABELS) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<Label>ตั้งแต่วันที่</Label>
					<DatePicker bind:value={form.startDate} min="2024-01-01" max="2035-12-31" label="วันที่เริ่มลา" align="left" class="w-full" />
				</div>
				<div>
					<Label>ถึงวันที่</Label>
					<DatePicker bind:value={form.endDate} min={form.startDate} max="2035-12-31" label="วันที่สิ้นสุดการลา" align="left" class="w-full" />
				</div>
			</div>
			<div>
				<Label for="leave-reason">เหตุผล</Label>
				<textarea id="leave-reason" rows="3" maxlength="500" required class="input min-h-[84px] w-full resize-y py-2" bind:value={form.reason}></textarea>
			</div>
		</form>
		{#snippet footer()}
			<Button variant="outline" onclick={() => (isFormOpen = false)}>ยกเลิก</Button>
			<Button type="submit" form="staff-leave-form" disabled={isSubmitting || !form.reason.trim()}>
				{#if isSubmitting}<LoaderCircle size={15} class="animate-spin" />{/if}บันทึก
			</Button>
		{/snippet}
	</Modal>

	<Modal bind:open={isReviewOpen} title="พิจารณาใบลาครู">
		{#if reviewing}
			<p class="text-body">{reviewing.teacherName} · {TYPE_LABELS[reviewing.type]} · {dateRange(reviewing)}</p>
			<p class="mt-1 text-small text-ink-faint">{reviewing.reason}</p>
			<Label for="review-note" class="mt-4">หมายเหตุ (ไม่บังคับ)</Label>
			<textarea id="review-note" rows="2" maxlength="300" class="input w-full resize-y py-2" bind:value={reviewNote}></textarea>
		{/if}
		{#snippet footer()}
			<Button variant="outline-destructive" onclick={() => review('REJECTED')}><X size={15} />ไม่อนุมัติ</Button>
			<Button onclick={() => review('APPROVED')}><Check size={15} />อนุมัติ</Button>
		{/snippet}
	</Modal>
{/if}
