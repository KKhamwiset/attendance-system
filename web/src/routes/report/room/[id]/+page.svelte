<script lang="ts">
	// Public: one classroom's attendance for a chosen day — every student x every period.
	import { page } from '$app/state';
	import RoomAttendanceReport from '#lib/components/report/RoomAttendanceReport.svelte';
	import { ArrowLeft } from '@lucide/svelte';

	// ?date=YYYY-MM-DD opens a given day (links from the home page's status board).
	const requestedDate = typeof location === 'undefined' ? undefined : (new URLSearchParams(location.search).get('date') ?? undefined);
</script>

<button class="back-link" onclick={() => history.back()}>
	<ArrowLeft size={16} />กลับ
</button>

<RoomAttendanceReport classroomId={page.params.id!} initialDate={requestedDate} />
