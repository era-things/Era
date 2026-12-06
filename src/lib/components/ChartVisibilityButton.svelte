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

<button type="button" aria-label={label} title={label} {onclick}>
	<span class="icon" aria-hidden="true">
		{#if hidden}
			<Plus size={9} />
		{:else}
			<Minus size={9} />
		{/if}
	</span>
</button>

<style>
	button {
		grid-area: 1 / 1;
		position: sticky;
		inset-inline-end: 4px;
		z-index: 5;
		place-self: start end;
		display: grid;
		place-items: center end;
		width: 28px;
		height: 28px;
		margin-block-start: 6px;
		margin-inline-end: 4px;
	}
	.icon {
		display: grid;
		place-items: center;
		width: 14px;
		height: 14px;
		border: 1px solid var(--line);
		border-radius: 3px;
		background: var(--paper);
		color: var(--ink);
	}
	button:hover .icon {
		background: var(--hover);
	}
</style>
