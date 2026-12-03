<script lang="ts">
	// Hover card for a homeroom teacher chip: sign-in state, the rooms they look after, and what they checked today.
	import type { Teacher } from '#lib/types.js';
	import { avatarStore } from '#lib/stores/avatars.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { attendanceStore } from '#lib/stores/attendance.svelte.js';
	import { formatPeriodLabel } from '#lib/utils/attendance.js';
	import UserAvatar from '#lib/components/ui/UserAvatar.svelte';
	import { CircleAlert, CircleCheck, Lock } from '@lucide/svelte';

	let { teacher }: { teacher: Teacher } = $props();

	const homeroomClassrooms = $derived(
		classroomStore.classrooms
			.filter((classroom) => classroom.homeroomTeacherIds.includes(teacher.id))
			.sort((first, second) => first.name.localeCompare(second.name, 'th'))
	);
	// sessions keep the recorder's name, not their id
	const checkedToday = $derived(
		attendanceStore.sessions.filter((session) => session.recordedBy === teacher.name).sort((first, second) => first.period - second.period)
	);
</script>

<div class="flex items-center gap-3">
	<UserAvatar src={avatarStore.getUrl('TEACHER', teacher.id, teacher.hasAvatar)} name={teacher.name} size="md" />
	<div class="min-w-0">
		<p class="truncate text-lead font-semibold">{teacher.name}</p>
		{#if teacher.locked}
			<p class="flex items-center gap-1 text-small text-absent-ink"><Lock size={13} class="shrink-0" />ถูกล็อก (ใส่ PIN ผิดหลายครั้ง)</p>
		{:else if teacher.hasPin === false}
			<p class="flex items-center gap-1 text-small text-ink-soft"><CircleAlert size={13} class="shrink-0 text-late" />ยังไม่ได้ตั้ง PIN</p>
		{:else}
			<p class="flex items-center gap-1 text-small text-ink-soft"><CircleCheck size={13} class="shrink-0 text-present" />เข้าสู่ระบบด้วย PIN ได้</p>
		{/if}
	</div>
</div>

<dl class="mt-3 space-y-2 border-t border-line pt-3 text-small">
	<div>
		<dt class="text-ink-faint">ครูประจำชั้น</dt>
		<dd class="mt-0.5 text-ink">{homeroomClassrooms.map((classroom) => classroom.name).join(', ') || '—'}</dd>
	</div>
	<div>
		<dt class="text-ink-faint">เช็คชื่อวันนี้</dt>
		<dd class="mt-0.5 text-ink">
			{#if checkedToday.length}
				{checkedToday
					.map((session) => `${classroomStore.getById(session.classroomId)?.name ?? '—'} ${formatPeriodLabel(session.period)}`)
					.join(' · ')}
			{:else}
				<span class="text-ink-faint">ยังไม่ได้เช็คชื่อ</span>
			{/if}
		</dd>
	</div>
</dl>
