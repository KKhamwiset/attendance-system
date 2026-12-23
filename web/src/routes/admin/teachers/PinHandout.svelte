<script lang="ts">
	// The printed PIN handout: one slip per teacher (name, PIN, sign-in link and a QR code that opens the sign-in page with their name picked).
	// It is moved to <body> so that, when printing, everything else on the page can be hidden (see the print styles below).
	import { renderSVG } from 'uqr';
	import { schoolStore } from '#lib/stores/school.svelte.js';

	let { entries }: { entries: { teacherId: string; name: string; pin: string }[] } = $props();

	const loginUrl = `${location.origin}/login`;
	const teacherLoginUrl = (teacherId: string) => `${loginUrl}?teacher=${encodeURIComponent(teacherId)}`;
	const moveToBody = (node: HTMLElement) => {
		document.body.appendChild(node);
		return () => node.remove();
	};
</script>

<div class="pin-handout" {@attach moveToBody}>
	{#each entries as entry (entry.teacherId)}
		<article class="pin-slip">
			<div class="min-w-0 flex-1">
				<p class="text-caption text-ink-soft">{schoolStore.info.name} · PIN เข้าสู่ระบบสำหรับครู</p>
				<p class="mt-1 text-title font-semibold text-ink">ครู {entry.name}</p>
				<p class="mt-2 text-small text-ink-soft">PIN ของคุณ</p>
				<p class="mono text-[30px] leading-tight font-semibold tracking-[0.35em] text-ink">{entry.pin}</p>
				<p class="mt-2 text-caption text-ink-soft">
					สแกน QR หรือเปิด <span class="mono">{loginUrl}</span> แล้วเลือกชื่อตัวเองและใส่ PIN · เปลี่ยน PIN เองได้ที่หน้าโปรไฟล์ · อย่าให้ผู้อื่นเห็น PIN นี้
				</p>
			</div>
			<div class="pin-qr" aria-hidden="true">{@html renderSVG(teacherLoginUrl(entry.teacherId), { border: 1 })}</div>
		</article>
	{/each}
</div>

<style>
	.pin-handout {
		display: none;
	}
	.pin-slip {
		display: flex;
		gap: 12px;
		align-items: center;
		padding: 12px 14px;
		border: 1px dashed #888;
		break-inside: avoid;
	}
	.pin-qr {
		width: 92px;
		height: 92px;
		flex-shrink: 0;
	}
	.pin-qr :global(svg) {
		width: 100%;
		height: 100%;
	}
	@media print {
		:global(body > *:not(.pin-handout)) {
			display: none !important;
		}
		.pin-handout {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 0;
		}
		@page {
			size: A4;
			margin: 10mm;
		}
	}
</style>
