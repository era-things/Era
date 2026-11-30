<script lang="ts">
	import type { Snippet } from 'svelte';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let {
		open = $bindable(false),
		card = false,
		chevron = true,
		lazy = false,
		class: className = '',
		summary,
		children
	}: {
		open?: boolean;
		card?: boolean;
		chevron?: boolean;
		lazy?: boolean;
		class?: string;
		summary: Snippet;
		children: Snippet;
	} = $props();
</script>

<details class={['era-disclosure', card && 'era-card', className]} bind:open>
	<summary>
		{#if chevron}
			<ChevronRight size={14} class="disclosure-chevron" aria-hidden="true" />
		{/if}
		{@render summary()}
	</summary>
	{#if !lazy || open}
		{@render children()}
	{/if}
</details>

<style>
	.era-disclosure > summary {
		display: flex;
		align-items: center;
		gap: 8px;
		list-style: none;
	}
	.era-disclosure > summary::-webkit-details-marker {
		display: none;
	}
	.era-disclosure > summary :global(.disclosure-chevron) {
		flex: none;
		color: var(--muted);
		transition: transform 140ms ease-out;
	}
	.era-disclosure[open] > summary :global(.disclosure-chevron) {
		transform: rotate(90deg);
	}
</style>
