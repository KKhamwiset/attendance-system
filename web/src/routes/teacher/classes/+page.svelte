<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { MapPin, Users, ChevronRight } from '@lucide/svelte';

	const homeroomClassrooms = $derived(app.classrooms.filter((classroom) => classroom.homeroomTeacherIds.includes(app.currentTeacherId)));
</script>

<PageHeader title="ห้องเรียนที่รับผิดชอบ" subtitle="ห้องที่คุณเป็นครูประจำชั้น — จัดการรายชื่อนักเรียนและข้อมูลห้องได้" />

<div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
	{#each homeroomClassrooms as classroom (classroom.id)}
		<a href="/teacher/classes/{classroom.id}" class="card group p-5 transition-shadow hover:shadow-md">
			<div class="flex items-start justify-between">
				<div class="flex size-12 items-center justify-center rounded-xl bg-brand-50 font-display text-[17px] font-semibold text-brand-700">
					{classroom.name.replace('ม.', '')}
				</div>
				<ChevronRight size={18} class="text-slate-300 transition-colors group-hover:text-brand-500" />
			</div>
			<h2 class="mt-4 font-semibold text-slate-900">ห้อง {classroom.name}</h2>
			<div class="mt-2 space-y-1 text-[13px] text-slate-500">
				<p class="flex items-center gap-1.5"><MapPin size={14} />{classroom.room}</p>
				<p class="flex items-center gap-1.5"><Users size={14} />นักเรียน {app.getStudentsInClassroom(classroom.id).length} คน</p>
			</div>
			<div class="mt-4 border-t border-line pt-3 text-[12px] text-slate-500">
				ครูประจำชั้น: {classroom.homeroomTeacherIds.map((teacherId) => app.getTeacher(teacherId)?.name).join(', ')}
			</div>
		</a>
	{:else}
		<div class="card col-span-full p-10 text-center text-[13px] text-slate-500">ยังไม่มีห้องที่คุณรับผิดชอบ ติดต่อผู้ดูแลระบบเพื่อมอบหมายห้อง</div>
	{/each}
</div>
