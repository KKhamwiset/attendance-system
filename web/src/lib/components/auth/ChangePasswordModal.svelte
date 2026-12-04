<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { toastStore } from '#lib/stores/toast.svelte.js';
	import Modal from '#lib/components/ui/Modal.svelte';

	let { open = $bindable(false) }: { open: boolean } = $props();

	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmedPassword = $state('');
	let isSaving = $state(false);
	let errorMessage = $state('');

	$effect(() => {
		if (open) {
			currentPassword = newPassword = confirmedPassword = errorMessage = '';
		}
	});

	async function savePassword() {
		errorMessage = '';
		if (newPassword.length < 8) {
			return (errorMessage = 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
		}
		if (newPassword !== confirmedPassword) {
			return (errorMessage = 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
		}
		isSaving = true;
		try {
			await authStore.changePassword(currentPassword, newPassword);
			toastStore.show('เปลี่ยนรหัสผ่านแล้ว — อุปกรณ์อื่นที่เข้าสู่ระบบแอดมินไว้ถูกออกจากระบบ');
			open = false;
		} catch (error) {
			errorMessage = (error as Error).message;
		} finally {
			isSaving = false;
		}
	}
</script>

<Modal bind:open title="เปลี่ยนรหัสผ่านผู้ดูแลระบบ">
	<div class="grid gap-4">
		<div>
			<Label  for="current-password">รหัสผ่านเดิม</Label>
			<Input id="current-password" type="password" autocomplete="current-password" bind:value={currentPassword} />
		</div>
		<div>
			<Label  for="new-password">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</Label>
			<Input id="new-password" type="password" autocomplete="new-password" bind:value={newPassword} />
		</div>
		<div>
			<Label  for="confirmed-password">ยืนยันรหัสผ่านใหม่</Label>
			<Input id="confirmed-password" type="password" autocomplete="new-password" bind:value={confirmedPassword} />
		</div>
		<p class="text-small text-ink-faint">อุปกรณ์อื่นที่เข้าสู่ระบบแอดมินไว้จะถูกออกจากระบบ เครื่องนี้ใช้งานต่อได้</p>
		{#if errorMessage}<Alert>{errorMessage}</Alert>{/if}
	</div>
	{#snippet footer()}
		<Button variant="outline" onclick={() => (open = false)}>ยกเลิก</Button>
		<Button onclick={savePassword} disabled={isSaving}>บันทึกรหัสผ่านใหม่</Button>
	{/snippet}
</Modal>
