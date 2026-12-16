<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { CircleCheck, Clock, ScanFace, UserX, Users } from '@lucide/svelte';
	import FaceCamera from '#lib/components/face/FaceCamera.svelte';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	import { featureAudience } from '#lib/utils/departments.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { faceStore } from '#lib/stores/face.svelte.js';
	import type { FaceScanResult } from '#lib/types.js';
	import { readFace, type FaceBox } from '#lib/utils/face.js';

	// Gate device: a staff account stays signed in, the camera faces the students and teachers walking in.
	const SCAN_INTERVAL_MS = 350;
	/** How long a result card stays up before the next student can scan. */
	const RESULT_HOLD_MS = 2500;
	const UNKNOWN_HOLD_MS = 1200;

	// the gate kiosk is ฝ่ายบริหารทั่วไป's (and the admin's)
	const isStaff = $derived(authStore.canUse('gateScan'));

	let video = $state<HTMLVideoElement | null>(null);
	let isReady = $state(false);
	let box = $state<FaceBox | null>(null);
	let boxTone = $state<'neutral' | 'good' | 'bad'>('neutral');
	let hint = $state('มองกล้องตรงๆ ทีละคน');
	let result = $state<FaceScanResult | null>(null);
	let errorMessage = $state('');
	let holdUntil = 0;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let isStopped = false;

	const presentCount = $derived(faceStore.checkIns.filter((checkIn) => checkIn.status === 'present').length);
	const lateCount = $derived(faceStore.checkIns.filter((checkIn) => checkIn.status === 'late').length);
	const teacherCount = $derived(faceStore.checkIns.filter((checkIn) => checkIn.kind === 'teacher').length);

	const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' });

	async function tick() {
		if (isStopped) {
			return;
		}
		try {
			if (isReady && video && video.readyState >= 2 && Date.now() >= holdUntil && !document.hidden) {
				await scanOnce(video);
			}
		} catch {
			errorMessage = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กำลังลองใหม่...';
			holdUntil = Date.now() + 2000;
		}
		timer = setTimeout(tick, SCAN_INTERVAL_MS);
	}

	/** Once the hold time is over, the last person's card goes, so whoever stands at the camera next never sees it as theirs. */
	function clearExpiredResult() {
		if (result && Date.now() >= holdUntil) {
			result = null;
		}
	}

	async function scanOnce(source: HTMLVideoElement) {
		const reading = await readFace(source);
		if (reading.kind === 'none') {
			box = null;
			hint = 'มองกล้องตรงๆ ทีละคน';
			clearExpiredResult();
			return;
		}
		if (reading.kind === 'many') {
			box = null;
			hint = 'เห็นหลายใบหน้า — ให้สแกนทีละคน';
			clearExpiredResult();
			return;
		}
		box = reading.box;
		if (reading.kind === 'far') {
			boxTone = 'neutral';
			hint = 'เข้ามาใกล้กล้องอีกนิด';
			clearExpiredResult();
			return;
		}
		hint = 'กำลังตรวจสอบ...';
		const scanResult = await faceStore.scan(reading.descriptor);
		errorMessage = '';
		result = scanResult;
		boxTone = scanResult.matched ? 'good' : 'bad';
		holdUntil = Date.now() + (scanResult.matched ? RESULT_HOLD_MS : UNKNOWN_HOLD_MS);
		hint = 'มองกล้องตรงๆ ทีละคน';
	}

	onMount(() => {
		if (isStaff) {
			faceStore.loadCheckIns().catch(() => {});
		}
		tick();
	});

	onDestroy(() => {
		isStopped = true;
		if (timer) {
			clearTimeout(timer);
		}
	});
</script>

<svelte:head><title>สแกนหน้าเข้าโรงเรียน</title></svelte:head>

{#if !isStaff}
	<Forbidden requiredRole="{featureAudience('gateScan')} หรือผู้ดูแลระบบ" />
{:else}
	<PageHeader title="สแกนหน้าเข้าโรงเรียน" subtitle="วางเครื่องนี้ไว้ที่ประตู นักเรียนและครูมองกล้องทีละคน ระบบบันทึกเวลามาถึงให้เอง (วันละครั้งต่อคน)" />

	<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
		<section class="space-y-3">
			<FaceCamera bind:video bind:isReady {box} {boxTone} />

			<div class="min-h-28 rounded-lg border border-line bg-white p-4" aria-live="polite">
				{#if result?.matched}
					<div class="flex items-center gap-4">
						<UserAvatar src={avatarStore.getUrl(result.person.kind === 'teacher' ? 'TEACHER' : 'STUDENT', result.person.id, result.person.hasAvatar)} name={result.person.name} size="lg" />
						<div class="min-w-0 flex-1">
							<p class="truncate text-title font-semibold">
								{result.person.name}{#if result.person.nickname}<span class="font-normal text-ink-faint"> ({result.person.nickname})</span>{/if}
							</p>
							{#if result.person.kind === 'teacher'}
								<p class="text-small text-ink-faint">ครู</p>
							{:else}
								<p class="text-small text-ink-faint">{result.person.classroomName} · เลขที่ {result.person.number} · {result.person.code}</p>
							{/if}
						</div>
						<div class="text-right">
							{#if result.checkIn.status === 'late'}
								<p class="flex items-center justify-end gap-1.5 text-lead font-semibold text-late-ink"><Clock size={18} /> มาสาย</p>
							{:else}
								<p class="flex items-center justify-end gap-1.5 text-lead font-semibold text-present-ink"><CircleCheck size={18} /> มาทันเวลา</p>
							{/if}
							<p class="text-small text-ink-faint">
								{result.alreadyCheckedIn ? 'สแกนไปแล้วเมื่อ' : 'เวลา'}
								{timeOf(result.checkIn.checkedInAt)} น.
							</p>
						</div>
					</div>
				{:else if result && !result.matched}
					<div class="flex items-center gap-3 text-absent-ink">
						<UserX size={28} />
						<div>
							<p class="text-lead font-semibold">{result.reason === 'ambiguous' ? 'ไม่แน่ใจว่าเป็นใคร' : 'ไม่รู้จักใบหน้านี้'}</p>
							<p class="text-small text-ink-faint">
								{result.reason === 'ambiguous' ? 'ลองถอดแมส/แว่น แล้วมองกล้องตรงๆ อีกครั้ง' : 'ยังไม่ได้ลงทะเบียนใบหน้า หรือแสงไม่พอ — ให้ครูเช็คชื่อแทน'}
							</p>
						</div>
					</div>
				{:else}
					<div class="flex items-center gap-3 text-ink-soft">
						<ScanFace size={28} />
						<p class="text-lead">{isReady ? hint : 'รอกล้องพร้อม...'}</p>
					</div>
				{/if}
				{#if errorMessage}<p class="mt-2 text-small text-absent-ink">{errorMessage}</p>{/if}
			</div>
		</section>

		<section class="rounded-lg border border-line bg-white">
			<div class="flex items-center justify-between gap-3 border-b border-line p-4">
				<h2 class="flex items-center gap-2 text-title font-semibold"><Users size={20} /> มาถึงวันนี้</h2>
				<p class="text-small text-ink-soft">
					<span class="font-semibold text-present-ink">{presentCount}</span> ทันเวลา ·
					<span class="font-semibold text-late-ink">{lateCount}</span> สาย{#if teacherCount}{' '}· ครู
						<span class="font-semibold text-ink">{teacherCount}</span>{/if}
				</p>
			</div>
			{#if faceStore.checkIns.length === 0}
				<p class="p-6 text-center text-small text-ink-faint">ยังไม่มีใครสแกนวันนี้</p>
			{:else}
				<ul class="max-h-[32rem] divide-y divide-line overflow-y-auto">
					{#each faceStore.checkIns as checkIn (checkIn.id)}
						<li class="flex items-center justify-between gap-3 px-4 py-2.5">
							<div class="min-w-0">
								<p class="truncate text-body">{checkIn.name}</p>
								<p class="text-caption text-ink-faint">{checkIn.kind === 'teacher' ? 'ครู' : `${checkIn.classroomName} · เลขที่ ${checkIn.number}`}</p>
							</div>
							<div class="shrink-0 text-right">
								<p class="figure text-small">{timeOf(checkIn.checkedInAt)}</p>
								<p class="text-caption {checkIn.status === 'late' ? 'text-late-ink' : 'text-present-ink'}">{checkIn.status === 'late' ? 'สาย' : 'ทันเวลา'}</p>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
{/if}
