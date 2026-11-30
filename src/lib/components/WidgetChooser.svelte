<script lang="ts">
	import type { ChooserOption } from '../era-day-entries';
	import MenuPopover from './MenuPopover.svelte';

	let {
		choices,
		onmanage
	}: {
		choices: ChooserOption[];
		onmanage: () => void;
	} = $props();
</script>

<div class="chooser">
	<MenuPopover
		items={choices}
		emptyText="All widgets added."
		restoreFocusOnSelect={false}
		triggerClass="add-button"
		triggerLabel="+"
		triggerAriaLabel="Add widget"
		menuClass="widget-chooser"
		side="top"
		sideOffset={6}
		onselect={(choice) => {
			choices.find(({ id }) => id === choice.id)?.add();
		}}
	>
		{#snippet footer(close)}
			<button
				type="button"
				class="era-menu-item manage-button"
				onclick={() => {
					close();
					onmanage();
				}}>Layout settings</button
			>
		{/snippet}
	</MenuPopover>
</div>

<style>
	.chooser {
		--menu-hover: var(--hover-soft);
		display: grid;
		gap: 10px;
	}
	.chooser :global(.add-button) {
		width: 100%;
		height: 28px;
		border-radius: 3px 3px 10px 10px;
		font-size: 20px;
		font-weight: 700;
		color: color-mix(in srgb, var(--muted) 55%, transparent);
		background: var(--surface-subtle);
	}
	.chooser :global(.add-button:hover) {
		background: var(--hover-soft);
	}
	.chooser :global(.widget-chooser) {
		width: var(--bits-popover-anchor-width);
		min-width: 180px;
	}
	.chooser :global(.widget-chooser .era-menu-item) {
		gap: 8px;
		padding: 8px;
	}
	.chooser :global(.manage-button) {
		border-top: 1px solid var(--line);
		color: var(--accent);
		margin-top: 4px;
		padding-top: 10px;
	}
</style>
