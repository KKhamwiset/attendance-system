<script lang="ts">
	import { Check, CircleAlert, GraduationCap, Plus, Users } from '@lucide/svelte';
	import type { ParsedClassroomSheet } from './import-shared.js';

	let { sheets }: { sheets: ParsedClassroomSheet[] } = $props();
</script>

<div class="max-h-[520px] space-y-3 overflow-auto p-5">
	{#each sheets as roomSheet, sheetIndex (`${roomSheet.sheetName}-${sheetIndex}`)}
		<div class="overflow-hidden rounded-xl border border-line">
			<div class="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-page/50 px-4 py-3">
				<div class="flex flex-wrap items-center gap-2">
					<GraduationCap size={16} class="text-brand-600" />
					<span class="text-[16px] font-semibold text-ink">
						{roomSheet.roomName || 'ไม่พบชื่อห้องในหัวชีต'}
					</span>
					<span class="text-[13px] text-ink-faint">(ชีต: {roomSheet.sheetName})</span>
					{#if !roomSheet.roomName || roomSheet.grade === null}
						<span class="chip-danger"><CircleAlert size={13} class="shrink-0 text-absent" />ไม่พบชื่อห้อง/ระดับชั้น</span>
					{:else if roomSheet.classroomId}
						<span class="chip text-ink-soft"><Check size={13} class="shrink-0 text-present" />มีห้องในระบบ</span>
					{:else}
						<span class="chip"><Plus size={13} class="shrink-0 text-present" />สร้างห้องใหม่</span>
					{/if}
				</div>
				<span class="text-[14px] text-ink-faint">
					นักเรียน {roomSheet.rows.length} คน · ครู {roomSheet.teachers.length} คน
				</span>
			</div>

			{#if roomSheet.error}
				<p class="flex items-start gap-2 border-b border-line bg-absent-50 px-4 py-2.5 text-[14px] text-absent-ink" role="alert">
					<CircleAlert size={15} class="mt-0.5 shrink-0" />{roomSheet.error}
				</p>
			{/if}

			<div class="px-4 py-3">
				<div class="mb-2 flex items-center gap-1.5 text-[14px] font-medium text-ink-faint">
					<Users size={15} />
					<span>ครูที่ปรึกษา</span>
				</div>
				{#if roomSheet.teachers.length}
					<ol class="space-y-1.5 text-[15px] text-ink">
						{#each roomSheet.teachers as teacher, teacherIndex}
							<li class="flex flex-wrap items-center gap-2">
								<span class="mono text-[13px] text-ink-faint">{teacherIndex + 1}.</span>
								<span class="font-medium">{teacher.name}</span>
								{#if teacher.isNew}
									<span class="chip"><Plus size={13} class="shrink-0 text-present" />ครูใหม่</span>
								{:else}
									<span class="chip text-ink-soft"><Check size={13} class="shrink-0 text-present" />มีในระบบ</span>
								{/if}
							</li>
						{/each}
					</ol>
				{:else}
					<p class="text-[14px] text-ink-faint">ไม่พบรายชื่อครูที่ปรึกษาในหัวชีต</p>
				{/if}
			</div>
		</div>
	{/each}
</div>
