<script lang="ts">
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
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
					<span class="text-lead font-semibold text-ink">
						{roomSheet.roomName || 'ไม่พบชื่อห้องในหัวชีต'}
					</span>
					<span class="text-caption text-ink-faint">(ชีต: {roomSheet.sheetName})</span>
					{#if !roomSheet.roomName || roomSheet.grade === null}
						<Badge variant="destructive"><CircleAlert size={13} class="shrink-0 text-absent" />ไม่พบชื่อห้อง/ระดับชั้น</Badge>
					{:else if roomSheet.classroomId}
						<Badge class="text-ink-soft"><Check size={13} class="shrink-0 text-present" />มีห้องในระบบ</Badge>
					{:else}
						<Badge><Plus size={13} class="shrink-0 text-present" />สร้างห้องใหม่</Badge>
					{/if}
				</div>
				<span class="text-small text-ink-faint">
					นักเรียน {roomSheet.rows.length} คน · ครู {roomSheet.teachers.length} คน
				</span>
			</div>

			{#if roomSheet.error}
				<Alert class="flex items-start gap-2 border-b border-line px-4 py-2.5 text-small rounded-none">
					<CircleAlert size={15} class="mt-0.5 shrink-0" />{roomSheet.error}
				</Alert>
			{/if}

			<div class="px-4 py-3">
				<div class="mb-2 flex items-center gap-1.5 text-small font-medium text-ink-faint">
					<Users size={15} />
					<span>ครูที่ปรึกษา</span>
				</div>
				{#if roomSheet.teachers.length}
					<ol class="space-y-1.5 text-body text-ink">
						{#each roomSheet.teachers as teacher, teacherIndex}
							<li class="flex flex-wrap items-center gap-2">
								<span class="mono text-caption text-ink-faint">{teacherIndex + 1}.</span>
								<span class="font-medium">{teacher.name}</span>
								{#if teacher.isNew}
									<Badge><Plus size={13} class="shrink-0 text-present" />ครูใหม่</Badge>
								{:else}
									<Badge class="text-ink-soft"><Check size={13} class="shrink-0 text-present" />มีในระบบ</Badge>
								{/if}
							</li>
						{/each}
					</ol>
				{:else}
					<p class="text-small text-ink-faint">ไม่พบรายชื่อครูที่ปรึกษาในหัวชีต</p>
				{/if}
			</div>
		</div>
	{/each}
</div>
