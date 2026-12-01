<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import Modal from './Modal.svelte';

	let { open = $bindable(false) }: { open: boolean } = $props();

	let current = $state('');
	let next = $state('');
	let confirmPw = $state('');
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		if (open) current = next = confirmPw = error = '';
	});

	async function save() {
		error = '';
		if (next.length < 8) return (error = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
		if (next !== confirmPw) return (error = 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
		busy = true;
		try {
			await app.changePassword(current, next);
			app.toast('เปลี่ยนรหัสผ่านแล้ว — อุปกรณ์อื่นที่เข้าสู่ระบบแอดมินไว้ถูกออกจากระบบ');
			open = false;
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Modal bind:open title="เปลี่ยนรหัสผ่านผู้ดูแลระบบ">
	<div class="grid gap-4">
		<div>
			<label class="label" for="pw-cur">รหัสผ่านเดิม</label>
			<input id="pw-cur" class="input" type="password" autocomplete="current-password" bind:value={current} />
		</div>
		<div>
			<label class="label" for="pw-new">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</label>
			<input id="pw-new" class="input" type="password" autocomplete="new-password" bind:value={next} />
		</div>
		<div>
			<label class="label" for="pw-confirm">ยืนยันรหัสผ่านใหม่</label>
			<input id="pw-confirm" class="input" type="password" autocomplete="new-password" bind:value={confirmPw} />
		</div>
		<p class="text-[12px] text-slate-500">อุปกรณ์อื่นที่เข้าสู่ระบบแอดมินไว้จะถูกออกจากระบบ เครื่องนี้ใช้งานต่อได้</p>
		{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">{error}</p>{/if}
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save} disabled={busy}>บันทึกรหัสผ่านใหม่</button>
	{/snippet}
</Modal>
