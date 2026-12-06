<script lang="ts" module>
	type LineStatus = { enabled: boolean; bot: { basicId: string; displayName: string } | null };

	// asked once per page load: after the first room page, every room shows the button straight away
	let statusRequest: Promise<LineStatus> | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import Modal from '#lib/components/ui/Modal.svelte';
	import { apiClient } from '#lib/stores/api.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { MessageCircle, Copy, Unlink, ExternalLink, LoaderCircle } from '@lucide/svelte';

	// The room's LINE parent groups: make a one-time code, type it in the group, and the bot answers there for this room.
	let { classroomId, classroomName }: { classroomId: string; classroomName: string } = $props();

	type LineGroup = { groupId: string; name: string | null; boundAt: string | null };
	type BindCode = { code: string; expiresAt: string };

	const BIND_CODE_LIFETIME_MS = 10 * 60_000;

	let status = $state<LineStatus | null>(null);
	let isStatusLoading = $state(true);
	let isOpen = $state(false);
	let isCreatingCode = $state(false);
	let groups = $state<LineGroup[]>([]);
	let bindCode = $state<BindCode | null>(null);
	let now = $state(Date.now());
	const minutesLeft = $derived(bindCode ? Math.max(0, Math.ceil((Date.parse(bindCode.expiresAt) - now) / 60_000)) : 0);

	// a spinning button while we ask; no button at all once we know the LINE keys are not on the server
	onMount(() => {
		statusRequest ??= apiClient.request<LineStatus>('/line/status');
		statusRequest
			.then((result) => (status = result))
			.catch(() => (statusRequest = null))
			.finally(() => (isStatusLoading = false));
	});

	const fetchGroups = () => apiClient.request<LineGroup[]>(`/line/groups?classroomId=${classroomId}`);

	// the code is made as the dialog opens, so it is ready to type; one still valid from earlier is kept
	async function open() {
		isOpen = true;
		if (!bindCode || Date.parse(bindCode.expiresAt) <= Date.now()) {
			bindCode = null;
			createBindCode();
		}
		try {
			groups = await fetchGroups();
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		}
	}

	async function createBindCode() {
		if (isCreatingCode) {
			return;
		}
		isCreatingCode = true;
		try {
			bindCode = await apiClient.request<BindCode>('/line/bind-codes', { method: 'POST', body: { classroomId } });
			now = Date.now();
		} catch (error) {
			toastStore.show((error as Error).message, 'error');
		} finally {
			isCreatingCode = false;
		}
	}

	// While a code is waiting, check every few seconds whether a group has used it, and say so here.
	$effect(() => {
		const code = bindCode;
		if (!isOpen || !code) {
			return;
		}
		const codeCreatedAt = Date.parse(code.expiresAt) - BIND_CODE_LIFETIME_MS; // server time, like boundAt
		const timer = setInterval(async () => {
			now = Date.now();
			if (now >= Date.parse(code.expiresAt)) {
				bindCode = null;
				return;
			}
			const latest = await fetchGroups().catch(() => null);
			if (!latest) {
				return;
			}
			groups = latest;
			const newlyBound = latest.find((group) => group.boundAt && Date.parse(group.boundAt) >= codeCreatedAt);
			if (newlyBound) {
				bindCode = null;
				toastStore.show(`ผูกกลุ่ม ${newlyBound.name ?? 'LINE'} กับห้อง ${classroomName} แล้ว`);
			}
		}, 3000);
		return () => clearInterval(timer);
	});

	async function copyCode() {
		if (!bindCode) {
			return;
		}
		try {
			await navigator.clipboard.writeText(bindCode.code);
			toastStore.show('คัดลอกรหัสแล้ว');
		} catch {
			toastStore.show('คัดลอกไม่ได้ — พิมพ์รหัสเองได้เลย', 'error');
		}
	}

	async function unbind(group: LineGroup) {
		await toastStore.runAction(async () => {
			await apiClient.request(`/line/groups/${encodeURIComponent(group.groupId)}`, { method: 'DELETE' });
			groups = groups.filter((item) => item.groupId !== group.groupId);
		}, 'ยกเลิกการผูกกลุ่มแล้ว');
	}

	const formatBoundAt = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

{#if isStatusLoading}
	<Button variant="outline" disabled aria-busy="true"><LoaderCircle size={16} class="motion-safe:animate-spin" />กลุ่ม LINE</Button>
{:else if status?.enabled}
	<Button variant="outline" onclick={open}><MessageCircle size={16} />กลุ่ม LINE</Button>

	<Modal bind:open={isOpen} title="กลุ่ม LINE ของห้อง {classroomName}">
		<section>
			<h2 class="font-semibold text-ink">กลุ่มที่ผูกไว้</h2>
			{#if groups.length}
				<ul class="mt-2 divide-y divide-line rounded-lg border border-line">
					{#each groups as group (group.groupId)}
						<li class="flex items-center justify-between gap-3 px-3 py-2">
							<div class="min-w-0">
								<p class="truncate text-ink">{group.name ?? 'กลุ่ม LINE (ไม่ทราบชื่อ)'}</p>
								{#if group.boundAt}<p class="text-small text-ink-faint">ผูกเมื่อ {formatBoundAt(group.boundAt)}</p>{/if}
							</div>
							<Button variant="row-destructive" class="shrink-0" onclick={() => unbind(group)}><Unlink size={15} />ยกเลิกการผูก</Button>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-1 text-ink-faint">ยังไม่มีกลุ่ม — ทำตามขั้นตอนด้านล่าง</p>
			{/if}
		</section>

		<section class="mt-5">
			<h2 class="font-semibold text-ink">ผูกกลุ่มใหม่</h2>
			<ol class="mt-2 list-decimal space-y-1.5 pl-5 text-ink-soft">
				<li>
					เพิ่ม{#if status.bot}
						<a class="inline-flex items-center gap-1 font-medium text-brand-700 underline" href="https://line.me/R/ti/p/{encodeURIComponent(status.bot.basicId)}" target="_blank" rel="noreferrer"
							>{status.bot.displayName} ({status.bot.basicId})<ExternalLink size={13} /></a
						>{:else}บัญชี LINE ของโรงเรียน{/if} เป็นเพื่อน
				</li>
				<li>ในกลุ่ม LINE ผู้ปกครองของห้อง กด เชิญ แล้วเลือกบัญชีนั้น</li>
				<li>พิมพ์รหัสด้านล่างในกลุ่มภายใน 10 นาที — หน้านี้จะขึ้นชื่อกลุ่มให้เองเมื่อผูกสำเร็จ</li>
			</ol>

			{#if bindCode}
				<div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-brand-50 px-4 py-3">
					<div>
						<p class="font-mono text-3xl font-semibold tracking-[0.2em] text-brand-700">{bindCode.code}</p>
						<p class="text-small text-ink-soft">ใช้ได้ครั้งเดียว · เหลืออีก {minutesLeft} นาที</p>
					</div>
					<Button variant="outline" onclick={copyCode}><Copy size={16} />คัดลอก</Button>
				</div>
			{:else if isCreatingCode}
				<!-- same box as the code, so nothing jumps when it arrives -->
				<div class="mt-4 rounded-lg bg-brand-50 px-4 py-3" aria-live="polite">
					<p class="font-mono text-3xl font-semibold tracking-[0.2em] text-brand-700/30 motion-safe:animate-pulse" aria-hidden="true">······</p>
					<p class="flex items-center gap-1.5 text-small text-ink-soft"><LoaderCircle size={13} class="motion-safe:animate-spin" />กำลังสร้างรหัส...</p>
				</div>
			{:else}
				<Button class="mt-4" onclick={createBindCode}>สร้างรหัสใหม่</Button>
			{/if}
			<p class="mt-4 text-small text-ink-faint">ในกลุ่มพิมพ์ "สรุป" เพื่อดูการมาเรียนของห้องวันนี้ — บอทส่งจำนวนพร้อมรูปรายงานรายวัน ซึ่งมีชื่อนักเรียนทั้งห้อง ทุกคนในกลุ่มเห็น</p>
		</section>
	</Modal>
{/if}
