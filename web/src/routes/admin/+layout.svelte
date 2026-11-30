<script lang="ts">
	import { app } from '#lib/store.svelte.js';
	import Forbidden from '#lib/components/Forbidden.svelte';
	let { children } = $props();
</script>

{#if app.role === 'admin'}
	{@render children()}
{:else}
	<Forbidden need="ผู้ดูแลระบบ" />
{/if}
