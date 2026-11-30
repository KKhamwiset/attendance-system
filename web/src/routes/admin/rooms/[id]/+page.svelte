<script lang="ts">
	import { page } from '$app/state';
	import ClassroomManager from '#lib/components/ClassroomManager.svelte';
</script>

<ClassroomManager classroomId={page.params.id!} back="/admin/rooms" />
