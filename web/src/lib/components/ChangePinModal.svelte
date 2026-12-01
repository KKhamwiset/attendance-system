<script lang="ts">
	import { app, PIN_LENGTH } from '#lib/store.svelte.js';
	import Modal from './Modal.svelte';

	let { open = $bindable(false) }: { open: boolean } = $props();

	let current = $state('');
	let next = $state('');
	let confirmPin = $state('');
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		if (open) {
			current = next = confirmPin = error = '';
		}
	});

	const digits = (v: string) => v.replace(/\D/g, '').slice(0, PIN_LENGTH);

	async function save() {
		error = '';
		if (current.length !== PIN_LENGTH || next.length !== PIN_LENGTH) return (error = `PIN ต้องเป็นตัวเลข ${PIN_LENGTH} หลัก`);
		if (next !== confirmPin) return (error = 'PIN ใหม่ทั้งสองช่องไม่ตรงกัน');
		if (next === current) return (error = 'PIN ใหม่ต้องไม่ซ้ำกับ PIN เดิม');
		busy = true;
		try {
			await app.changePin(current, next);
			app.toast('เปลี่ยน PIN แล้ว — เครื่องอื่นที่เคยเข้าไว้ต้องใส่ PIN ใหม่');
			open = false;
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Modal bind:open title="เปลี่ยน PIN">
	<div class="grid gap-4">
		<div>
			<label class="label" for="pin-cur">PIN เดิม</label>
			<input id="pin-cur" class="input mono tracking-[0.3em]" type="password" inputmode="numeric" autocomplete="off" maxlength={PIN_LENGTH} bind:value={current} oninput={() => (current = digits(current))} />
		</div>
		<div>
			<label class="label" for="pin-new">PIN ใหม่ (ตัวเลข {PIN_LENGTH} หลัก)</label>
			<input id="pin-new" class="input mono tracking-[0.3em]" type="password" inputmode="numeric" autocomplete="off" maxlength={PIN_LENGTH} bind:value={next} oninput={() => (next = digits(next))} />
		</div>
		<div>
			<label class="label" for="pin-confirm">ยืนยัน PIN ใหม่</label>
			<input id="pin-confirm" class="input mono tracking-[0.3em]" type="password" inputmode="numeric" autocomplete="off" maxlength={PIN_LENGTH} bind:value={confirmPin} oninput={() => (confirmPin = digits(confirmPin))} />
		</div>
		<p class="text-[12px] text-slate-500">เครื่องอื่นที่เคยเข้าสู่ระบบไว้จะต้องใส่ PIN ใหม่ เครื่องนี้ใช้งานต่อได้เลย</p>
		{#if error}<p class="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">{error}</p>{/if}
	</div>
	{#snippet footer()}
		<button class="btn-ghost" onclick={() => (open = false)}>ยกเลิก</button>
		<button class="btn-primary" onclick={save} disabled={busy}>บันทึก PIN ใหม่</button>
	{/snippet}
</Modal>
