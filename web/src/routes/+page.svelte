<script lang="ts">
	import { goto } from '$app/navigation';
	import { app } from '#lib/store.svelte.js';

	// No public page for now: send everyone to where they work.
	$effect(() => {
		goto(app.role === 'admin' ? '/admin/rooms' : app.role === 'teacher' ? '/teacher' : '/login', { replaceState: true });
	});
</script>
