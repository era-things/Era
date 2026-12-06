<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';

	let {
		chart,
		hidden = false,
		onclick
	}: {
		chart: 'hours' | 'trends';
		hidden?: boolean;
		onclick: () => void;
	} = $props();

	const label = $derived(`${hidden ? 'Show' : 'Hide'} ${chart} chart`);
</script>

<button type="button" class="era-btn-sm" aria-label={label} title={label} {onclick}>
	{#if hidden}
		<Plus size={13} aria-hidden="true" />
	{:else}
		<Minus size={13} aria-hidden="true" />
	{/if}
</button>

<style>
	button {
		grid-area: 1 / 1;
		position: sticky;
		inset-inline-end: 4px;
		z-index: 5;
		place-self: start end;
		display: grid;
		place-items: center;
		width: 28px;
		margin-block-start: 6px;
		margin-inline-end: 4px;
		padding-inline: 0;
	}
</style>
