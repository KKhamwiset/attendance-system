<script lang="ts">
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import { PIN_LENGTH } from '#lib/utils/attendance.js';
	import Modal from '#lib/components/ui/Modal.svelte';

	let { open = $bindable(false) }: { open: boolean } = $props();

	let currentPin = $state('');
	let newPin = $state('');
	let confirmedPin = $state('');
	let isSaving = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (open) {
			currentPin = newPin = confirmedPin = errorMessage = '';
		}
	});

	const keepDigitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, PIN_LENGTH);

	async function savePin() {
		errorMessage = '';
		if (currentPin.length !== PIN_LENGTH || newPin.length !== PIN_LENGTH) {
			return (errorMessage = `PIN ต้องเป็นตัวเลข ${PIN_LENGTH} หลัก`);
		}
		if (newPin !== confirmedPin) {
			return (errorMessage = 'PIN ใหม่ทั้งสองช่องไม่ตรงกัน');
		}
		if (newPin === currentPin) {
			return (errorMessage = 'PIN ใหม่ต้องไม่ซ้ำกับ PIN เดิม');
		}
		isSaving = true;
		try {
			await authStore.changePin(currentPin, newPin);
			toastStore.show('เปลี่ยน PIN แล้ว — เครื่องอื่นที่เคยเข้าไว้ต้องใส่ PIN ใหม่');
			open = false;
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isSaving = false;
		}
	}
</script>

<Modal bind:open title="เปลี่ยน PIN">
	<div class="grid gap-4">
		<div>
			<label class="label" for="current-pin">PIN เดิม</label>
			<Input
				id="current-pin"
				class="mono tracking-[0.3em]"
				type="password"
				inputmode="numeric"
				autocomplete="off"
				maxlength={PIN_LENGTH}
				bind:value={currentPin}
				oninput={() => (currentPin = keepDigitsOnly(currentPin))}
			/>
		</div>
		<div>
			<label class="label" for="new-pin">PIN ใหม่ (ตัวเลข {PIN_LENGTH} หลัก)</label>
			<Input
				id="new-pin"
				class="mono tracking-[0.3em]"
				type="password"
				inputmode="numeric"
				autocomplete="off"
				maxlength={PIN_LENGTH}
				bind:value={newPin}
				oninput={() => (newPin = keepDigitsOnly(newPin))}
			/>
		</div>
		<div>
			<label class="label" for="confirmed-pin">ยืนยัน PIN ใหม่</label>
			<Input
				id="confirmed-pin"
				class="mono tracking-[0.3em]"
				type="password"
				inputmode="numeric"
				autocomplete="off"
				maxlength={PIN_LENGTH}
				bind:value={confirmedPin}
				oninput={() => (confirmedPin = keepDigitsOnly(confirmedPin))}
			/>
		</div>
		<p class="text-small text-ink-faint">เครื่องอื่นที่เคยเข้าสู่ระบบไว้จะต้องใส่ PIN ใหม่ เครื่องนี้ใช้งานต่อได้เลย</p>
		{#if errorMessage}<p class="rounded-lg bg-absent-50 px-3 py-2 text-body text-absent-ink" role="alert">{errorMessage}</p>{/if}
	</div>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (open = false)}>ยกเลิก</Button>
		<Button onclick={savePin} disabled={isSaving}>บันทึก PIN ใหม่</Button>
	{/snippet}
</Modal>
