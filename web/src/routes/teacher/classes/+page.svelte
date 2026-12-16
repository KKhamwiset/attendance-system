<script lang="ts">
	import { getRoomLocation } from '#lib/utils/attendance.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { classroomStore } from '#lib/stores/classrooms.svelte.js';
	import { studentStore } from '#lib/stores/students.svelte.js';
	import { teacherStore } from '#lib/stores/teachers.svelte.js';
	import PageHeader from '#lib/components/ui/PageHeader.svelte';
	import { MapPin, Users, ChevronRight } from '@lucide/svelte';

	const homeroomClassrooms = $derived(classroomStore.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(authStore.currentTeacherId)));
</script>

<PageHeader title="ห้องเรียนที่รับผิดชอบ" subtitle="ห้องที่คุณเป็นครูที่ปรึกษา — จัดการรายชื่อนักเรียนและข้อมูลห้องได้" />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	{#each homeroomClassrooms as classroom (classroom.id)}
		<a href="/teacher/classes/{classroom.id}" class="card group p-5 transition-shadow hover:shadow-md">
			<div class="flex items-start justify-between">
				<div class="flex size-12 items-center justify-center rounded-xl bg-brand-50 font-display text-title font-semibold text-brand-700">
					{classroom.name.replace('ม.', '')}
				</div>
				<ChevronRight size={18} class="text-ink-faint/50 transition-colors group-hover:text-brand-500" />
			</div>
			<h2 class="mt-4 font-semibold text-ink">ห้อง {classroom.name}</h2>
			<div class="mt-2 space-y-1 text-body text-ink-faint">
				{#if getRoomLocation(classroom.room)}<p class="flex items-center gap-1.5"><MapPin size={14} />{getRoomLocation(classroom.room)}</p>{/if}
				<p class="flex items-center gap-1.5"><Users size={14} />นักเรียน {studentStore.getByClassroom(classroom.id).length} คน</p>
			</div>
			<div class="mt-4 border-t border-line pt-3 text-small text-ink-faint">
				ครูที่ปรึกษา: {classroom.homeroomTeacherIds.map((teacherId) => teacherStore.getById(teacherId)?.name).join(', ')}
			</div>
		</a>
	{:else}
		<div class="card col-span-full p-10 text-center text-body text-ink-faint">ยังไม่มีห้องที่คุณรับผิดชอบ ติดต่อผู้ดูแลระบบเพื่อมอบหมายห้อง</div>
	{/each}
</div>
