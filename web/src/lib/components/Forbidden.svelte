<script lang="ts">
	import { ShieldAlert } from '@lucide/svelte';
	/** Who the page is for, e.g. "ผู้ดูแลระบบ" — shown in the message. */
	let { requiredRole }: { requiredRole: string } = $props();
</script>

<div class="card mx-auto mt-16 max-w-md p-8 text-center">
	<div class="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
		<ShieldAlert size={24} />
	</div>
	<h2 class="text-[18px] font-semibold">ไม่มีสิทธิ์เข้าถึงหน้านี้</h2>
	<p class="mt-1 text-[15px] text-ink-faint">หน้านี้สำหรับ{requiredRole} กรุณาเข้าสู่ระบบด้วยบัญชีที่มีสิทธิ์</p>
	<a href="/login" class="btn-primary mt-5">เข้าสู่ระบบ</a>
</div>
