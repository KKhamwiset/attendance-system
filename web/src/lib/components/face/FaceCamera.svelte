<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { Camera, LoaderCircle } from '@lucide/svelte';
	import { describeCameraError, loadFaceModels, type FaceBox } from '#lib/utils/face.js';

	// Live front-camera preview (mirrored, like a mirror) with an optional box around the detected face.
	let {
		video = $bindable(null),
		isReady = $bindable(false),
		box = null,
		boxTone = 'neutral'
	}: {
		video?: HTMLVideoElement | null;
		isReady?: boolean;
		box?: FaceBox | null;
		boxTone?: 'neutral' | 'good' | 'bad';
	} = $props();

	let stream: MediaStream | null = null;
	let errorMessage = $state('');
	let status = $state('กำลังเปิดกล้อง...');
	let videoWidth = $state(640);
	let videoHeight = $state(480);

	onMount(async () => {
		try {
			stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
			if (!video) {
				return;
			}
			video.srcObject = stream;
			await video.play();
			videoWidth = video.videoWidth || 640;
			videoHeight = video.videoHeight || 480;
			status = 'กำลังโหลดระบบจดจำใบหน้า (ครั้งแรกอาจใช้เวลาสักครู่)...';
			await loadFaceModels();
			status = '';
			isReady = true;
		} catch (error) {
			errorMessage = error instanceof DOMException || !globalThis.isSecureContext ? describeCameraError(error) : 'โหลดระบบจดจำใบหน้าไม่สำเร็จ ลองรีเฟรชหน้า';
		}
	});

	onDestroy(() => {
		stream?.getTracks().forEach((track) => track.stop());
		isReady = false;
	});

	const boxStyle = $derived(
		box
			? `left:${100 - ((box.x + box.width) / videoWidth) * 100}%;top:${(box.y / videoHeight) * 100}%;width:${(box.width / videoWidth) * 100}%;height:${(box.height / videoHeight) * 100}%`
			: ''
	);
	const boxColor = $derived(boxTone === 'good' ? 'border-present' : boxTone === 'bad' ? 'border-absent' : 'border-white');
</script>

<div class="relative w-full overflow-hidden rounded-lg border border-ink bg-ink" style="aspect-ratio:{videoWidth}/{videoHeight}">
	<!-- svelte-ignore a11y_media_has_caption -->
	<video bind:this={video} class="h-full w-full -scale-x-100 object-cover" playsinline muted></video>
	{#if box}
		<div class="pointer-events-none absolute rounded-md border-4 transition-all duration-150 {boxColor}" style={boxStyle}></div>
	{/if}
	{#if errorMessage}
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/90 p-6 text-center text-white">
			<Camera size={36} />
			<p class="text-body">{errorMessage}</p>
		</div>
	{:else if status}
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/70 p-6 text-center text-white">
			<LoaderCircle size={32} class="animate-spin" />
			<p class="text-small">{status}</p>
		</div>
	{/if}
</div>
