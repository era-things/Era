<script lang="ts">
	import type { ChooserOption } from '../era-day-entries';
	import { dismissible } from '../ui-actions';

	let {
		choices,
		onmanage
	}: {
		choices: ChooserOption[];
		onmanage: () => void;
	} = $props();

	let choosing = $state(false);
	let addButton: HTMLButtonElement | undefined = $state();
</script>

<div
	class="chooser"
	use:dismissible={{
		open: choosing,
		ondismiss: (reason) => {
			choosing = false;
			if (reason === 'escape') addButton?.focus();
		}
	}}
>
	{#if choosing}
		<div class="widget-chooser">
			{#each choices as choice (choice.id)}
				<button
					type="button"
					onclick={() => {
						choice.add();
						choosing = false;
					}}
				>
					{#if choice.color}<span class="era-swatch" style:background={choice.color}></span>{/if}
					{choice.name}
				</button>
			{/each}
			{#if !choices.length}<p>All widgets added.</p>{/if}
			<button type="button" class="manage-button" onclick={onmanage}>Layout settings</button>
		</div>
	{/if}
	<button
		class="add-button"
		type="button"
		aria-label="Add widget"
		aria-expanded={choosing}
		bind:this={addButton}
		onclick={() => (choosing = !choosing)}>+</button
	>
</div>

<style>
	.chooser {
		display: grid;
		gap: 10px;
	}
	button {
		border: 0;
		background: transparent;
		border-radius: 3px;
	}
	button:hover {
		background: var(--hover-soft);
	}
	.add-button {
		width: 100%;
		height: 28px;
		border-radius: 3px 3px 10px 10px;
		font-size: 20px;
		font-weight: 700;
		color: color-mix(in srgb, var(--muted) 55%, transparent);
		background: var(--surface-subtle);
	}
	.widget-chooser {
		border: 1px solid var(--line);
		border-radius: 4px;
		padding: 4px;
	}
	.widget-chooser button {
		display: flex;
		align-items: center;
		gap: 8px;
		width: 100%;
		text-align: left;
		padding: 8px;
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.widget-chooser p {
		margin: 8px;
		font-size: 12px;
		color: var(--muted);
	}
	.manage-button {
		border-top: 1px solid var(--line);
		color: var(--accent);
		margin-top: 4px;
		padding-top: 10px;
	}
</style>
