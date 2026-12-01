<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import Forbidden from '#lib/components/Forbidden.svelte';
	let { children } = $props();
</script>

{#if app.role === 'teacher'}
	{@render children()}
{:else}
	<Forbidden requiredRole="ครูผู้สอน" />
{/if}
