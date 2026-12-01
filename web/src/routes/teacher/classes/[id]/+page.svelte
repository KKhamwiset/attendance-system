<script lang="ts">
	import { page } from '$app/state';
	import { app } from '#lib/store.svelte.js';
	import ClassroomManager from '#lib/components/ClassroomManager.svelte';
	import Forbidden from '#lib/components/Forbidden.svelte';
</script>

{#if app.canManageClassroom(page.params.id!)}
	<ClassroomManager classroomId={page.params.id!} backHref="/teacher/classes" />
{:else}
	<Forbidden requiredRole="ครูประจำชั้นของห้องนี้" />
{/if}