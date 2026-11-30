<script lang="ts">
	import History from '@lucide/svelte/icons/history';
	import { NUTRIENTS, type FoodItem } from '../nutrition';
	import { createRemoteQuery } from '../remote-query.svelte';
	import MenuPopover from './MenuPopover.svelte';

	let { load, onselect }: { load: (signal: AbortSignal) => Promise<FoodItem[]>; onselect: (item: FoodItem) => boolean } = $props();
	let open = $state(false);
	let query = $state('');
	let search = $state<HTMLInputElement>();
	const history = createRemoteQuery<FoodItem[]>(
		[],
		(signal) => (open ? load(signal) : null),
		{ clearOnDisable: true }
	);
	const matches = $derived(
		history.data.filter((item) => item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
	);
</script>

<div class="history-root">
	<MenuPopover
		bind:open
		onOpenChange={(next) => {
			if (next) query = '';
		}}
		triggerClass="era-icon-btn history-toggle"
		triggerAriaLabel="Add previous item"
		triggerTitle="Add previous item"
		menuClass="history-menu"
		menuAriaLabel="Previous nutrition items"
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			search?.focus();
		}}
	>
		{#snippet trigger()}
			<History size={16} strokeWidth={1.7} aria-hidden="true" />
		{/snippet}
		<input
			class="era-field search-input"
			bind:this={search}
			bind:value={query}
			aria-label="Find previous item"
			placeholder="Find item"
			type="search"
		/>
		<div class="results">
			{#if history.loading}
				<p role="status">Loading items…</p>
			{:else if history.error}
				<p role="alert">Could not load previous items. <button type="button" onclick={history.retry}>Retry</button></p>
			{:else}
			{#each matches as item}
				<button
					class="era-menu-item previous-item"
					type="button"
					onclick={() => {
						if (onselect(item)) open = false;
					}}
				>
					<span class="name">{item.name}</span>
					<span class="nutrients"
						>{#each NUTRIENTS as nutrient}<span>{Math.round(item[nutrient.key])} {nutrient.shortLabel}</span
							>{/each}</span
					>
				</button>
			{:else}<p>{history.data.length ? 'No matching items' : 'No items from earlier days'}</p>{/each}
			{/if}
		</div>
	</MenuPopover>
</div>

<style>
	.history-root {
		--menu-hover: var(--nutrition-hover);
		--icon-btn-hover: var(--nutrition-hover);
	}
	.history-root :global(button:hover),
	button:hover {
		background: var(--nutrition-hover);
	}
	.history-root :global(.history-toggle) {
		height: var(--nutrition-row-height);
	}
	.history-root :global(.history-menu) {
		width: min(320px, calc(100vw - 64px));
		padding: 6px;
		background: var(--nutrition-surface);
	}
	.search-input {
		background: transparent;
		font-size: 12px;
	}
	.results {
		max-height: 220px;
		overflow: auto;
		margin-top: 4px;
	}
	.previous-item {
		display: grid;
		gap: 3px;
		padding: 6px;
	}
	.name {
		font-size: 12px;
		overflow-wrap: anywhere;
	}
	.nutrients {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		color: var(--muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}
	p {
		margin: 8px 6px;
		font-size: 12px;
		color: var(--muted);
	}
</style>
