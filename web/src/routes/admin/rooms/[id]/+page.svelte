<script lang="ts">
	import { page } from '$app/state';
	import ClassroomManager from '#lib/components/classroom/ClassroomManager.svelte';
</script>

<!-- Admin: manage a room's students (the admin layout already restricts this to admins). -->
<ClassroomManager classroomId={page.params.id!} backHref="/admin/rooms" />