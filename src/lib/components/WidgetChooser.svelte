<script lang="ts">
	import { Popover } from 'bits-ui';
	import type { ChooserOption } from '../era-day-entries';

	let {
		choices,
		onmanage
	}: {
		choices: ChooserOption[];
		onmanage: () => void;
	} = $props();

	let choosing = $state(false);
	let picked = false;
</script>

<div class="chooser">
	<Popover.Root bind:open={choosing}>
		<Popover.Trigger class="add-button" aria-label="Add widget">+</Popover.Trigger>
		<Popover.Content
			class="widget-chooser"
			side="top"
			sideOffset={6}
			align="start"
			trapFocus={false}
			onCloseAutoFocus={(event) => {
				if (picked) {
					picked = false;
					event.preventDefault();
				}
			}}
		>
			{#each choices as choice (choice.id)}
				<button
					type="button"
					onclick={() => {
						picked = true;
						choice.add();
						choosing = false;
					}}
				>
					{#if choice.color}<span class="era-swatch" style:background={choice.color}></span>{/if}
					{choice.name}
				</button>
			{/each}
			{#if !choices.length}<p>All widgets added.</p>{/if}
			<button
				type="button"
				class="manage-button"
				onclick={() => {
					picked = true;
					choosing = false;
					onmanage();
				}}>Layout settings</button
			>
		</Popover.Content>
	</Popover.Root>
</div>

<style>
	.chooser {
		display: grid;
		gap: 10px;
	}
	.chooser :global(button),
	button {
		border: 0;
		background: transparent;
		border-radius: 3px;
	}
	.chooser :global(button:hover),
	button:hover {
		background: var(--hover-soft);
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
	.chooser :global(.widget-chooser) {
		z-index: 20;
		width: var(--bits-popover-anchor-width);
		min-width: 180px;
		border: 1px solid var(--line);
		border-radius: 4px;
		background: var(--paper);
		padding: 4px;
		box-shadow: 0 4px 12px rgb(0 0 0 / 10%);
	}
	.chooser :global(.widget-chooser button) {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		text-align: left;
		padding: 8px;
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.chooser :global(.widget-chooser p) {
		margin: 8px;
		font-size: 12px;
		color: var(--muted);
	}
	.chooser :global(.manage-button) {
		border-top: 1px solid var(--line);
		color: var(--accent);
		margin-top: 4px;
		padding-top: 10px;
	}
</style>
