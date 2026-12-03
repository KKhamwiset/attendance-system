<script lang="ts">
	import { authStore } from '#lib/stores/auth.svelte.js';
	import Forbidden from '#lib/components/ui/Forbidden.svelte';
	let { children } = $props();
</script>

{#if authStore.role === 'teacher'}
	{@render children()}
{:else}
	<Forbidden requiredRole="ครูผู้สอน" />
{/if}
