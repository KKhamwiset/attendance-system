<script lang="ts">
	import { Camera, RotateCcw, ScanFace, Trash2 } from '@lucide/svelte';
	import FaceCamera from '#lib/components/face/FaceCamera.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { faceStore } from '#lib/stores/face.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import type { FaceEnrollment, Student } from '#lib/types.js';
	import { faceDistance, readFace, type FaceBox } from '#lib/utils/face.js';

	/** Photos per student: a few angles/expressions make recognition at the gate much steadier. */
	const PHOTOS_NEEDED = 3;
	const MAX_PHOTOS = 5;
	/** A new photo this far from the first one is probably someone else stepping in. */
	const SAME_PERSON_LIMIT = 0.6;

	const isAdmin = $derived(authStore.role === 'admin');
	const isStaff = $derived(authStore.role === 'teacher' || authStore.role === 'admin');

	// Admins enroll any room; teachers enroll the rooms they are homeroom teacher of (the API checks the same).
	const rooms = $derived(
		isAdmin
			? classroomStore.classrooms
			: classroomStore.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId))
	);
	let roomId = $state('');
	$effect(() => {
		if (!roomId && rooms.length > 0) {
			roomId = rooms[0]!.id;
		}
	});
	const students = $derived(roomId ? studentStore.getByClassroom(roomId) : []);

	let enrollments = $state<Record<string, FaceEnrollment>>({});
	const enrolledCount = $derived(students.filter((student) => enrollments[student.id]).length);

	async function loadEnrollments(classroomId: string) {
		const list = await faceStore.listEnrollments(classroomId);
		if (classroomId === roomId) {
			enrollments = Object.fromEntries(list.map((enrollment) => [enrollment.studentId, enrollment]));
		}
	}
	$effect(() => {
		if (roomId && isStaff) {
			loadEnrollments(roomId).catch(() => toastStore.show('โหลดข้อมูลใบหน้าไม่สำเร็จ', 'error'));
		}
	});

	// ---------- enroll dialog ----------
	let isDialogOpen = $state(false);
	let target = $state<Student | null>(null);
	let video = $state<HTMLVideoElement | null>(null);
	let isReady = $state(false);
	let box = $state<FaceBox | null>(null);
	let captures = $state<{ descriptor: number[]; preview: string }[]>([]);
	let hasConsent = $state(false);
	let isCapturing = $state(false);
	let captureMessage = $state('');

	function openEnroll(student: Student) {
		target = student;
		captures = [];
		hasConsent = false;
		captureMessage = '';
		box = null;
		isDialogOpen = true;
	}

	function snapshot(source: HTMLVideoElement) {
		const canvas = document.createElement('canvas');
		canvas.width = 160;
		canvas.height = Math.round((160 * source.videoHeight) / source.videoWidth);
		const context = canvas.getContext('2d')!;
		context.translate(canvas.width, 0);
		context.scale(-1, 1);
		context.drawImage(source, 0, 0, canvas.width, canvas.height);
		return canvas.toDataURL('image/jpeg', 0.7);
	}

	async function capture() {
		if (!video || isCapturing) {
			return;
		}
		isCapturing = true;
		captureMessage = '';
		try {
			const reading = await readFace(video);
			if (reading.kind === 'none') {
				captureMessage = 'ไม่เห็นใบหน้า — มองกล้องตรงๆ ในที่ที่มีแสงพอ';
				box = null;
				return;
			}
			if (reading.kind === 'many') {
				captureMessage = 'เห็นหลายใบหน้า — ให้มีแค่นักเรียนคนนี้ในกล้อง';
				box = null;
				return;
			}
			box = reading.box;
			if (reading.kind === 'far') {
				captureMessage = 'ใบหน้าเล็กไป — ให้นักเรียนเข้ามาใกล้กล้องอีกนิด';
				return;
			}
			const first = captures[0];
			if (first && faceDistance(first.descriptor, reading.descriptor) > SAME_PERSON_LIMIT) {
				captureMessage = 'รูปนี้ดูไม่เหมือนรูปแรก — เป็นคนเดียวกันหรือเปล่า? ถ้าใช่ให้กด "เริ่มใหม่"';
				return;
			}
			captures = [...captures, { descriptor: reading.descriptor, preview: snapshot(video) }];
			if (captures.length < PHOTOS_NEEDED) {
				captureMessage = 'ดีมาก — ขยับหน้าเล็กน้อย (หันซ้าย/ขวานิดๆ หรือยิ้ม) แล้วถ่ายอีกรูป';
			}
		} finally {
			isCapturing = false;
		}
	}

	async function save() {
		if (!target) {
			return;
		}
		const student = target;
		const descriptors = captures.map((captured) => captured.descriptor);
		await toastStore.runAction(async () => {
			await faceStore.enroll(student.id, descriptors);
			isDialogOpen = false;
			await loadEnrollments(student.classroomId);
		}, `ลงทะเบียนใบหน้า ${student.firstName} แล้ว`);
	}

	async function remove(student: Student) {
		if (!confirm(`ลบข้อมูลใบหน้าของ ${student.prefix}${student.firstName} ${student.lastName}?`)) {
			return;
		}
		await toastStore.runAction(async () => {
			await faceStore.removeEnrollment(student.id);
			await loadEnrollments(student.classroomId);
		}, 'ลบข้อมูลใบหน้าแล้ว');
	}

	const formatDate = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
</script>

<svelte:head><title>ลงทะเบียนใบหน้า</title></svelte:head>

{#if !isStaff}
	<Forbidden requiredRole="ครูหรือผู้ดูแลระบบ" />
{:else}
	<PageHeader title="ลงทะเบียนใบหน้า" subtitle="ถ่ายหน้านักเรียน {PHOTOS_NEEDED} รูปต่อคน เพื่อใช้สแกนเข้าโรงเรียน — ระบบเก็บเฉพาะค่าจดจำใบหน้า ไม่เก็บรูปถ่าย" />

	{#if rooms.length === 0}
		<p class="rounded-lg border border-line bg-white p-6 text-center text-ink-faint">
			ลงทะเบียนใบหน้าได้เฉพาะห้องที่คุณเป็นครูที่ปรึกษา — ยังไม่มีห้องที่คุณดูแล
		</p>
	{:else}
		<div class="mb-4 flex flex-wrap items-center gap-3">
			<div class="w-48">
				<Select.Root type="single" value={roomId} onValueChange={(value) => (roomId = value)}>
					<Select.Trigger class="w-full">{classroomStore.getById(roomId)?.name ?? 'เลือกห้อง'}</Select.Trigger>
					<Select.Content>
						{#each rooms as room (room.id)}
							<Select.Item value={room.id} label={room.name} />
						{/each}
					</Select.Content>
				</Select.Root>
			</div>
			<p class="text-small text-ink-soft">ลงทะเบียนแล้ว <span class="font-semibold text-ink">{enrolledCount}</span> / {students.length} คน</p>
		</div>

		<ul class="divide-y divide-line rounded-lg border border-line bg-white">
			{#each students as student (student.id)}
				{@const enrollment = enrollments[student.id]}
				<li class="flex flex-wrap items-center gap-3 px-4 py-3">
					<span class="figure w-8 text-small text-ink-faint">{student.number}</span>
					<UserAvatar src={avatarStore.getUrl('STUDENT', student.id, student.hasAvatar)} name={`${student.firstName} ${student.lastName}`} size="sm" />
					<div class="min-w-0 flex-1">
						<p class="truncate text-body">{student.prefix}{student.firstName} {student.lastName}</p>
						<p class="text-caption text-ink-faint">{student.code}</p>
					</div>
					{#if enrollment}
						<Badge title="โดย {enrollment.enrolledByName}">
							<ScanFace size={14} /> ลงทะเบียนแล้ว · {formatDate(enrollment.updatedAt)}
						</Badge>
						<Button variant="row" onclick={() => openEnroll(student)}><RotateCcw size={14} /> ถ่ายใหม่</Button>
						<Button variant="row-destructive" onclick={() => remove(student)}><Trash2 size={14} /> ลบ</Button>
					{:else}
						<Button variant="row" onclick={() => openEnroll(student)}><Camera size={14} /> ลงทะเบียน</Button>
					{/if}
				</li>
			{:else}
				<li class="p-6 text-center text-ink-faint">ห้องนี้ยังไม่มีนักเรียน</li>
			{/each}
		</ul>
	{/if}

	<Modal bind:open={isDialogOpen} title={target ? `ลงทะเบียนใบหน้า — ${target.prefix}${target.firstName} ${target.lastName}` : 'ลงทะเบียนใบหน้า'} size="lg">
		{#if isDialogOpen}
			<div class="space-y-4">
				<FaceCamera bind:video bind:isReady {box} boxTone="good" />
				<div class="flex flex-wrap items-center gap-2">
					{#each captures as captured, index (index)}
						<img src={captured.preview} alt="รูปที่ {index + 1}" class="h-16 rounded border border-line" />
					{/each}
					<span class="text-small text-ink-faint">ถ่ายแล้ว {captures.length}/{PHOTOS_NEEDED} รูป</span>
				</div>
				{#if captureMessage}<p class="text-small text-ink-soft">{captureMessage}</p>{/if}
				<label class="flex items-start gap-2 text-small">
					<Checkbox bind:checked={hasConsent} />
					<span>นักเรียน (และผู้ปกครอง กรณีอายุต่ำกว่า 20 ปี) ยินยอมให้ใช้ข้อมูลใบหน้าเพื่อเช็คเวลามาเรียนแล้ว</span>
				</label>
			</div>
		{/if}
		{#snippet footer()}
			<Button variant="outline" onclick={() => ((captures = []), (captureMessage = ''))} disabled={captures.length === 0}>เริ่มใหม่</Button>
			<Button variant="outline" onclick={capture} disabled={!isReady || isCapturing || captures.length >= MAX_PHOTOS}>
				<Camera size={16} /> ถ่ายรูป
			</Button>
			<Button onclick={save} disabled={captures.length < PHOTOS_NEEDED || !hasConsent || toastStore.isBusy}>บันทึก</Button>
		{/snippet}
	</Modal>
{/if}
